/**
 * CORAZELA — Stripe Checkout melalui Google Apps Script
 *
 * PASANG (sekali sahaja):
 *  1. Buat Google Sheet baharu "CORAZELA Pesanan" > Extensions > Apps Script > tampal fail ini.
 *  2. Project Settings > Script Properties, tambah:
 *       STRIPE_SK    = restricted key Stripe (rk_live_...) dengan kebenaran
 *                      "Checkout Sessions: Write" sahaja. (Dashboard > Developers > API keys > Create restricted key)
 *     (pilihan) SITE_URL  = lalai https://corazela.com.my/
 *     (pilihan) OWNER_EMAIL = lalai emel akaun Google pemilik skrip
 *     (pilihan) TG_TOKEN + TG_CHAT = hantar notifikasi ke Telegram
 *  3. Deploy > New deployment > Web app > Execute as: Me, Who has access: Anyone > Deploy.
 *  4. Salin URL ".../exec" ke config.js -> checkoutUrl.
 *
 * KESELAMATAN: harga diambil dari products.json di laman sebenar (SITE_URL), bukan dari pelayar
 * pelanggan. Status "PAID" hanya ditanda selepas Stripe sendiri mengesahkan payment_status=paid.
 */

var SHIP = { semenanjung: 8, sabahSarawak: 15, freeAbove: 150, fastExtra: 15 };   // mesti sama dengan config.js
var EAST = ['Sabah', 'Sarawak', 'W.P. Labuan'];
var NEGERI = ['Johor','Kedah','Kelantan','Melaka','Negeri Sembilan','Pahang','Perak','Perlis','Pulau Pinang',
  'Selangor','Terengganu','W.P. Kuala Lumpur','W.P. Putrajaya','Sabah','Sarawak','W.P. Labuan'];
var HEAD = ['Masa', 'No. Pesanan', 'Status', 'Nama', 'Telefon', 'Emel', 'Alamat', 'Barang', 'Jumlah (RM)', 'Stripe Session', 'Nota', 'Tracking'];

var DEFAULTS = { SITE_URL: 'https://corazela.com.my/', GOOGLE_CLIENT_ID: '635203574986-h3op4mrq0m95jbvrqg9e3ba0g9cn80rg.apps.googleusercontent.com' };
function prop_(k) {
  var v = PropertiesService.getScriptProperties().getProperty(k);
  if (v) return v;
  if (k === 'OWNER_EMAIL') return Session.getEffectiveUser().getEmail();   // pemilik skrip
  return DEFAULTS[k] || '';
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function clip_(s, n) { return String(s == null ? '' : s).replace(/[\r\n]+/g, ' ').trim().slice(0, n); }

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName('Pesanan') || ss.insertSheet('Pesanan');
  if (sh.getLastRow() === 0) { sh.appendRow(HEAD); sh.setFrozenRows(1); }
  else if (sh.getRange(1, HEAD.length).getValue() === '') sh.getRange(1, HEAD.length).setValue(HEAD[HEAD.length - 1]);
  return sh;
}

function stripe_(method, path, params) {
  var opt = { method: method, headers: { Authorization: 'Bearer ' + prop_('STRIPE_SK') }, muteHttpExceptions: true };
  if (params) {   // UrlFetchApp menukar nombor kepada "1.0" — hantar sebagai teks integer
    opt.payload = {};
    Object.keys(params).forEach(function (k) {
      var v = params[k];
      opt.payload[k] = typeof v === 'number' ? String(Math.round(v)) : v;
    });
  }
  var res = UrlFetchApp.fetch('https://api.stripe.com/v1' + path, opt);
  var out = JSON.parse(res.getContentText());
  if (res.getResponseCode() >= 300) throw new Error((out.error && out.error.message) || 'Stripe error');
  return out;
}

function catalog_() {
  var cache = CacheService.getScriptCache(), c = cache.get('catalog');
  if (c) return JSON.parse(c);
  var d = JSON.parse(UrlFetchApp.fetch(prop_('SITE_URL') + 'products.json').getContentText());
  var map = {};
  d.products.forEach(function (p) { if (!p.hidden) map[p.id] = p; });
  try { cache.put('catalog', JSON.stringify(map), 300); } catch (e) {}
  return map;
}

/** Pelanggan tekan "Bayar" -> cipta Stripe Checkout Session */
function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents);
    if (body.action === 'orders') return json_(orders_(body.token));
    var cu = body.customer || {}, items = body.items || [];
    if (!items.length || items.length > 30) return json_({ error: 'Your bag is empty.' });
    if (!cu.nama || !cu.tel || !cu.alamat || !/^\d{5}$/.test(cu.poskod || '') || NEGERI.indexOf(cu.negeri) < 0)
      return json_({ error: 'Please complete your delivery details.' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cu.email || '')) return json_({ error: 'Please enter a valid email.' });

    var cat = catalog_(), p = {}, sub = 0, desc = [], i = 0;
    items.forEach(function (it) {
      var prod = cat[it.id];
      var qty = Math.max(1, Math.min(20, parseInt(it.qty, 10) || 1));
      if (!prod) throw new Error('This item is no longer available: ' + it.id);
      var opts = Object.keys(it.opts || {}).map(function (k) { return clip_(k, 20) + ': ' + clip_(it.opts[k], 30); }).join(', ');
      var cents = Math.round(prod.price * 100);
      sub += cents * qty;
      p['line_items[' + i + '][quantity]'] = qty;
      p['line_items[' + i + '][price_data][currency]'] = 'myr';
      p['line_items[' + i + '][price_data][unit_amount]'] = cents;
      p['line_items[' + i + '][price_data][product_data][name]'] = prod.name + (opts ? ' (' + opts + ')' : '');
      if (prod.img) p['line_items[' + i + '][price_data][product_data][images][0]'] = prod.img;
      desc.push(prod.name + (opts ? ' [' + opts + ']' : '') + ' x' + qty);
      i++;
    });
    var fast = cu.kaedah === 'fast';
    var ship = (sub >= SHIP.freeAbove * 100 ? 0 : (EAST.indexOf(cu.negeri) >= 0 ? SHIP.sabahSarawak : SHIP.semenanjung) * 100)
      + (fast ? SHIP.fastExtra * 100 : 0);
    if (fast) desc.unshift('⚡ FAST SHIPPING (CJPacket Asia Sensitive)');
    if (ship) {
      p['line_items[' + i + '][quantity]'] = 1;
      p['line_items[' + i + '][price_data][currency]'] = 'myr';
      p['line_items[' + i + '][price_data][unit_amount]'] = ship;
      p['line_items[' + i + '][price_data][product_data][name]'] = (fast ? 'Fast Shipping (' : 'Standard Shipping (') + cu.negeri + ')';
    }

    var id = 'CZL' + Utilities.formatDate(new Date(), 'Asia/Kuala_Lumpur', 'yyMMdd') +
      Utilities.getUuid().slice(0, 4).toUpperCase();
    var site = prop_('SITE_URL');
    var addr = clip_(cu.alamat, 200) + ', ' + cu.poskod + ' ' + clip_(cu.bandar, 60) + ', ' + cu.negeri;

    p.mode = 'payment';
    p.customer_email = clip_(cu.email, 120);
    p.client_reference_id = id;
    p.success_url = site + '?sid={CHECKOUT_SESSION_ID}#/berjaya';
    p.cancel_url = site + '#/troli';
    p['metadata[order_id]'] = id;
    p['metadata[shipping]'] = fast ? 'FAST' : 'STANDARD';
    p['metadata[phone]'] = clip_(cu.tel, 30);
    p['metadata[address]'] = clip_(addr, 450);
    p['payment_intent_data[description]'] = 'CORAZELA ' + id;
    p['payment_intent_data[shipping][name]'] = clip_(cu.nama, 100);
    p['payment_intent_data[shipping][phone]'] = clip_(cu.tel, 30);
    p['payment_intent_data[shipping][address][line1]'] = clip_(cu.alamat, 200);
    p['payment_intent_data[shipping][address][postal_code]'] = cu.poskod;
    p['payment_intent_data[shipping][address][city]'] = clip_(cu.bandar, 60);
    p['payment_intent_data[shipping][address][state]'] = cu.negeri;
    p['payment_intent_data[shipping][address][country]'] = 'MY';

    var s = stripe_('post', '/checkout/sessions', p);
    sheet_().appendRow([new Date(), id, 'PENDING', clip_(cu.nama, 100), "'" + clip_(cu.tel, 30), clip_(cu.email, 120),
      addr, desc.join('\n'), (sub + ship) / 100, s.id, clip_(cu.nota, 200)]);
    return json_({ url: s.url, id: id });
  } catch (err) {
    return json_({ error: String(err.message || err) });
  }
}

/** Pelanggan kembali dari Stripe -> sahkan bayaran dengan Stripe sendiri */
function doGet(e) {
  var sid = (e.parameter && e.parameter.sid) || '';
  if (!/^cs_(live|test)_[A-Za-z0-9]+$/.test(sid)) return json_({ paid: false });
  try {
    var s = stripe_('get', '/checkout/sessions/' + sid);
    var paid = s.payment_status === 'paid';
    if (paid) markPaid_(s);
    return json_({ paid: paid, order: s.client_reference_id });
  } catch (err) {
    return json_({ paid: false, error: String(err.message || err) });
  }
}

function markPaid_(s) {
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    var sh = sheet_(), data = sh.getDataRange().getValues();
    for (var r = 1; r < data.length; r++) {
      if (data[r][9] !== s.id) continue;
      if (data[r][2] === 'PAID') return;              // dah diproses
      sh.getRange(r + 1, 3).setValue('PAID');
      var row = data[r];
      var msg = 'Pesanan baharu DIBAYAR: ' + row[1] + '\n\n' + row[7] + '\n\nJumlah: RM ' + Number(row[8]).toFixed(2) +
        '\nNama: ' + row[3] + '\nTel: ' + String(row[4]).replace(/^'/, '') + '\nAlamat: ' + row[6] +
        (row[10] ? '\nNota: ' + row[10] : '') + '\n\nLangkah: buat pesanan di CJ dengan alamat ini, kemudian hantar tracking kepada pelanggan.';
      if (prop_('OWNER_EMAIL')) MailApp.sendEmail(prop_('OWNER_EMAIL'), (String(row[7]).indexOf('FAST SHIPPING') >= 0 ? '⚡ FAST · ' : '🛍️ ') + 'CORAZELA ' + row[1] + ' — RM ' + Number(row[8]).toFixed(2), msg);
      if (prop_('TG_TOKEN') && prop_('TG_CHAT')) {
        UrlFetchApp.fetch('https://api.telegram.org/bot' + prop_('TG_TOKEN') + '/sendMessage',
          { method: 'post', payload: { chat_id: prop_('TG_CHAT'), text: msg }, muteHttpExceptions: true });
      }
      return;
    }
  } finally { lock.releaseLock(); }
}

/**
 * Jaring keselamatan: pelanggan yang bayar tapi tutup tab sebelum kembali ke laman.
 * Pasang trigger masa (Triggers > Add > checkPending > Time-driven > setiap 15 minit).
 */
function checkPending() {
  var data = sheet_().getDataRange().getValues(), cutoff = Date.now() - 2 * 86400000;
  for (var r = 1; r < data.length; r++) {
    if (data[r][2] !== 'PENDING' || new Date(data[r][0]).getTime() < cutoff) continue;
    try { var s = stripe_('get', '/checkout/sessions/' + data[r][9]); if (s.payment_status === 'paid') markPaid_(s); } catch (e) {}
  }
}

/**
 * Akaun pelanggan: pulangkan pesanan milik emel yang log masuk dengan Google.
 * Token ID disahkan oleh Google sendiri (tandatangan, tamat tempoh, audience = Client ID kedai ini)
 * sebelum sebarang data dibaca — pelanggan hanya nampak pesanan emel mereka sendiri.
 */
function orders_(token) {
  if (!token || !prop_('GOOGLE_CLIENT_ID')) return { error: 'Sign-in is not available.' };
  var res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(token), { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) return { error: 'Your session has expired. Please sign in again.' };
  var t = JSON.parse(res.getContentText());
  if (t.aud !== prop_('GOOGLE_CLIENT_ID') || String(t.email_verified) !== 'true' || !t.email) return { error: 'Invalid session.' };
  var email = String(t.email).toLowerCase(), data = sheet_().getDataRange().getValues(), out = [];
  for (var r = data.length - 1; r >= 1 && out.length < 50; r--) {
    var row = data[r];
    if (String(row[5]).toLowerCase() !== email) continue;
    if (row[2] === 'PENDING' && Date.now() - new Date(row[0]).getTime() > 2 * 86400000) continue;  // cubaan bayar yang ditinggalkan
    out.push({ id: row[1], at: new Date(row[0]).toISOString(), status: row[2], items: row[7], total: Number(row[8]) || 0, tracking: row[11] || '' });
  }
  return { orders: out };
}
