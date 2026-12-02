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
 *       CJ_API_KEY   = kunci API CJ (auto-order). Tambah juga fail kedua "variants.gs" (jana dengan automation/build_variants.py)
 *  Trigger: checkPending setiap 15 minit; syncCj setiap jam.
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
var HEAD = ['Masa', 'No. Pesanan', 'Status', 'Nama', 'Telefon', 'Emel', 'Alamat', 'Barang', 'Jumlah (RM)', 'Stripe Session', 'Nota', 'Tracking', 'CJ Order', 'CJ Status', 'Data'];
// indeks lajur (0-based)
var C_STATUS = 2, C_EMAIL = 5, C_TRACK = 11, C_CJID = 12, C_CJST = 13, C_DATA = 14;

var DEFAULTS = { SITE_URL: 'https://corazela.com.my/', MAIL_FROM: 'orders@corazela.com.my', MAIL_REPLY_TO: 'hello@corazela.com.my', GOOGLE_CLIENT_ID: '635203574986-h3op4mrq0m95jbvrqg9e3ba0g9cn80rg.apps.googleusercontent.com' };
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
  else {
    var h = sh.getRange(1, 1, 1, HEAD.length).getValues()[0];
    HEAD.forEach(function (name, i) { if (h[i] === '') sh.getRange(1, i + 1).setValue(name); });
  }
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
    var data = { fast: fast, nama: clip_(cu.nama, 50), tel: clip_(cu.tel, 20), alamat: clip_(cu.alamat, 300), poskod: cu.poskod,
      bandar: clip_(cu.bandar, 50), negeri: cu.negeri,
      items: items.map(function (it) { return { id: it.id, opts: it.opts || {}, qty: Math.max(1, Math.min(20, parseInt(it.qty, 10) || 1)) }; }) };
    sheet_().appendRow([new Date(), id, 'PENDING', clip_(cu.nama, 100), "'" + clip_(cu.tel, 30), clip_(cu.email, 120),
      addr, desc.join('\n'), (sub + ship) / 100, s.id, clip_(cu.nota, 200), '', '', '', JSON.stringify(data)]);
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
      var cj = createCjOrder_(sh, r + 1, row);
      var msg = 'Pesanan baharu DIBAYAR: ' + row[1] + '\n\n' + row[7] + '\n\nJumlah: RM ' + Number(row[8]).toFixed(2) +
        '\nNama: ' + row[3] + '\nTel: ' + String(row[4]).replace(/^'/, '') + '\nAlamat: ' + row[6] +
        (row[10] ? '\nNota: ' + row[10] : '') + '\n\n' + (cj.ok
          ? '✅ Pesanan CJ telah dicipta: ' + cj.orderId + ' (kos CJ ~$' + cj.amount + ').\nLangkah: buka CJ > My Orders, sahkan & BAYAR pesanan ini. Status & tracking akan dikemas kini kepada pelanggan secara automatik.'
          : '⚠️ Pesanan CJ GAGAL dicipta automatik: ' + cj.error + '\nSila buat pesanan di CJ secara manual dengan alamat di atas, kemudian isi No. CJ Order (lajur M) dalam Sheet.');
      sendCustomer_(row[5], 'Order confirmed: ' + row[1],
        '<p>Hi ' + esc_(String(row[3]).split(' ')[0]) + ',</p><p>Thank you for shopping with CORAZELA! We have received your payment and your order <b>' + esc_(row[1]) + '</b> is confirmed.</p>' +
        '<p><b>Items</b><br>' + esc_(row[7]).replace(/\n/g, '<br>') + '</p><p><b>Total paid:</b> RM ' + Number(row[8]).toFixed(2) + '<br><b>Delivery to:</b> ' + esc_(row[6]) + '</p>' +
        '<p>We will email you again when your parcel ships, with a tracking number.</p>');
      if (prop_('OWNER_EMAIL')) MailApp.sendEmail(prop_('OWNER_EMAIL'), (cj.ok ? '' : '⚠️ ') + (String(row[7]).indexOf('FAST SHIPPING') >= 0 ? '⚡ FAST · ' : '🛍️ ') + 'CORAZELA ' + row[1] + ' — RM ' + Number(row[8]).toFixed(2), msg);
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

/* ====================== AUTO-ORDER CJ DROPSHIPPING ======================
 * Script Property CJ_API_KEY (dimasukkan oleh pemilik) diperlukan.
 * Fail kedua "variants.gs" (CJ_VARIANTS) memetakan pilihan laman -> vid CJ.
 * Pesanan dicipta dengan payType 3 = CIPTA SAHAJA; pemilik bayar sendiri di CJ.
 * Trigger: syncCj setiap jam -> kemas kini status/tracking & emel pelanggan.
 */
var CJ_API = 'https://developers.cjdropshipping.com/api2.0/v1';
var CJ_LOGISTIC = { standard: 'CJPacket Asia Liquid Line', fast: 'CJPacket Asia Sensitive' };

function esc_(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

function sendCustomer_(to, subject, html) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(to || ''))) return;
  var body = '<div style="font-family:Arial,sans-serif;font-size:15px;color:#2a1f26;line-height:1.6;max-width:560px">' +
    '<p style="font-family:Georgia,serif;font-size:24px;letter-spacing:4px;color:#5b2a4a;margin:0 0 16px">CORAZELA</p>' + html +
    '<p style="color:#7b6b74;font-size:13px;margin-top:24px">Questions? Just reply to this email.<br>' +
    '<a href="' + prop_('SITE_URL') + '#/akaun" style="color:#5b2a4a">View my orders</a> · ' +
    '<a href="' + prop_('SITE_URL') + '" style="color:#5b2a4a">corazela.com.my</a></p></div>';
  var subj = 'CORAZELA · ' + subject;
  try {
    // Hantar dari orders@corazela.com.my jika alias "Send mail as" telah disediakan dalam Gmail pemilik
    var from = prop_('MAIL_FROM');
    if (from && GmailApp.getAliases().indexOf(from) >= 0) {
      GmailApp.sendEmail(String(to), subj, 'Please view this email in HTML.', { htmlBody: body, name: 'CORAZELA', from: from, replyTo: prop_('MAIL_REPLY_TO') });
      return;
    }
  } catch (e) {}
  try { MailApp.sendEmail({ to: String(to), subject: subj, name: 'CORAZELA', replyTo: prop_('MAIL_REPLY_TO'), htmlBody: body }); } catch (e) {}
}

function cjToken_() {
  var P = PropertiesService.getScriptProperties();
  var tok = P.getProperty('CJ_TOKEN'), exp = Number(P.getProperty('CJ_TOKEN_EXP') || 0);
  if (tok && exp > Date.now() + 86400000) return tok;
  if (!prop_('CJ_API_KEY')) throw new Error('CJ_API_KEY belum diset dalam Script Properties');
  var res = UrlFetchApp.fetch(CJ_API + '/authentication/getAccessToken', { method: 'post', contentType: 'application/json',
    payload: JSON.stringify({ apiKey: prop_('CJ_API_KEY') }), muteHttpExceptions: true });
  var out = JSON.parse(res.getContentText());
  if (!out.data || !out.data.accessToken) throw new Error('CJ token: ' + (out.message || res.getResponseCode()));
  var e = Date.parse(out.data.accessTokenExpiryDate) || (Date.now() + 14 * 86400000);
  P.setProperties({ CJ_TOKEN: out.data.accessToken, CJ_TOKEN_EXP: String(e) });
  return out.data.accessToken;
}

function cj_(method, path, body) {
  var opt = { method: method, headers: { 'CJ-Access-Token': cjToken_() }, muteHttpExceptions: true };
  if (body) { opt.contentType = 'application/json'; opt.payload = JSON.stringify(body); }
  var out = JSON.parse(UrlFetchApp.fetch(CJ_API + path, opt).getContentText() || '{}');
  if (out.code !== 200) throw new Error(out.message || ('CJ error ' + out.code));
  return out.data;
}

function vkey_(opts) {
  var o = {}; Object.keys(opts || {}).sort().forEach(function (k) { o[k] = opts[k]; });
  return JSON.stringify(o);
}

/** Cipta pesanan di CJ untuk baris Sheet (rowNum 1-based). Pulang {ok, orderId, amount} atau {ok:false, error}. */
function createCjOrder_(sh, rowNum, row) {
  try {
    if (row[C_CJID]) return { ok: true, orderId: row[C_CJID], amount: '?' };
    var d = JSON.parse(row[C_DATA] || '{}');
    if (!d.items) throw new Error('tiada data pesanan (pesanan lama)');
    if (typeof CJ_VARIANTS === 'undefined') throw new Error('fail variants.gs tiada');
    var products = d.items.map(function (it) {
      var vid = (CJ_VARIANTS[it.id] || {})[vkey_(it.opts)];
      if (!vid) throw new Error('varian CJ tidak dijumpai untuk ' + it.id + ' ' + vkey_(it.opts));
      return { vid: vid, quantity: it.qty, storeLineItemId: it.id };
    });
    var phone = String(d.tel || '').replace(/[^\d+]/g, '');
    var res = cj_('post', '/shopping/order/createOrderV2', {
      orderNumber: row[1], shippingCountryCode: 'MY', shippingCountry: 'Malaysia',
      shippingProvince: String(d.negeri).replace(/^W\.P\.\s*/, ''), shippingCity: d.bandar, shippingZip: d.poskod,
      shippingAddress: d.alamat, shippingCustomerName: d.nama, shippingPhone: phone, taxId: phone.replace(/\D/g, '') || '0',
      remark: 'CORAZELA ' + row[1], logisticName: d.fast ? CJ_LOGISTIC.fast : CJ_LOGISTIC.standard,
      fromCountryCode: 'CN', payType: 3, products: products });
    sh.getRange(rowNum, C_CJID + 1).setValue(res.orderId);
    sh.getRange(rowNum, C_CJST + 1).setValue('CREATED · belum bayar di CJ');
    return { ok: true, orderId: res.orderId, amount: (Number(res.productAmount || 0) + Number(res.postageAmount || 0)).toFixed(2) };
  } catch (e) {
    sh.getRange(rowNum, C_CJST + 1).setValue('ERROR: ' + String(e.message || e).slice(0, 200));
    return { ok: false, error: String(e.message || e) };
  }
}

/** Trigger setiap jam: semak status CJ, kemas kini Sheet & maklumkan pelanggan. */
function syncCj() {
  var sh = sheet_(), data = sh.getDataRange().getValues();
  for (var r = 1; r < data.length; r++) {
    var row = data[r], st = row[C_STATUS];
    if (st === 'PAID' && !row[C_CJID] && !row[C_CJST]) { createCjOrder_(sh, r + 1, row); continue; }   // cuba semula
    if (!row[C_CJID] || ['DELIVERED', 'CANCELLED', 'BATAL', 'SELESAI'].indexOf(st) >= 0) continue;
    var o;
    try { o = cj_('get', '/shopping/order/getOrderDetail?orderId=' + encodeURIComponent(row[C_CJID])); } catch (e) { continue; }
    Utilities.sleep(1100);
    var cs = String(o.orderStatus || ''), trk = o.trackNumber || '';
    var paidAtCj = ['PENDING', 'PROCESSING', 'UNSHIPPED'].indexOf(cs) >= 0;
    sh.getRange(r + 1, C_CJST + 1).setValue(cs + (cs === 'CREATED' || cs === 'IN_CART' || cs === 'UNPAID' ? ' · belum bayar di CJ' : ''));
    if (paidAtCj && st === 'PAID') {
      sh.getRange(r + 1, C_STATUS + 1).setValue('PROCESSING');
      sendCustomer_(row[C_EMAIL], 'Your order ' + row[1] + ' is being packed',
        '<p>Good news! Your order <b>' + esc_(row[1]) + '</b> is now being prepared for shipping.</p>' +
        '<p>We will email you your tracking number as soon as it ships.</p>');
    }
    if ((cs === 'SHIPPED' || cs === 'DELIVERED') && trk && !row[C_TRACK]) {
      sh.getRange(r + 1, C_TRACK + 1).setValue(trk);
      sh.getRange(r + 1, C_STATUS + 1).setValue(cs);
      var link = 'https://t.17track.net/en#nums=' + encodeURIComponent(trk);
      sendCustomer_(row[C_EMAIL], 'Your order ' + row[1] + ' has shipped 📦',
        '<p>Your order <b>' + esc_(row[1]) + '</b> is on its way!</p><p><b>Tracking number:</b> ' + esc_(trk) + '<br>' +
        '<a href="' + link + '" style="display:inline-block;margin-top:10px;background:#5b2a4a;color:#fff;padding:10px 20px;border-radius:999px;text-decoration:none">Track my parcel</a></p>' +
        '<p>' + (String(row[7]).indexOf('FAST SHIPPING') >= 0 ? 'Fast Shipping: usually arrives within 4–7 days.' : 'Standard shipping: usually arrives within 15–30 days.') +
        ' Tracking may take 1–2 days to show updates.</p>');
    } else if (cs === 'DELIVERED' && st !== 'DELIVERED') {
      sh.getRange(r + 1, C_STATUS + 1).setValue('DELIVERED');
    }
    if (cs === 'CANCELLED' && st !== 'CANCELLED') {
      sh.getRange(r + 1, C_STATUS + 1).setValue('CANCELLED');
      if (prop_('OWNER_EMAIL')) MailApp.sendEmail(prop_('OWNER_EMAIL'), '⚠️ CJ BATAL pesanan ' + row[1],
        'CJ telah membatalkan pesanan ' + row[C_CJID] + ' untuk ' + row[1] + ' (' + row[3] + ').\nSemak di CJ dan hubungi pelanggan / buat refund di Stripe jika perlu.');
    }
  }
}

/** Jalankan SEKALI dari editor (pilih fungsi ini > Run) untuk beri kebenaran Gmail & semak alias. */
function testEmailSetup() {
  var aliases = GmailApp.getAliases();
  Logger.log('Alias Gmail: ' + JSON.stringify(aliases));
  Logger.log(aliases.indexOf(prop_('MAIL_FROM')) >= 0 ? 'OK: emel pelanggan akan dihantar dari ' + prop_('MAIL_FROM') : 'BELUM: tambah "Send mail as" ' + prop_('MAIL_FROM') + ' dalam tetapan Gmail');
}
