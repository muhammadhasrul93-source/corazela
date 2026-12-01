(() => {
  const C = window.CORAZELA;
  const $ = (s, el = document) => el.querySelector(s);
  const app = $("#app");
  const RM = n => C.currency + " " + Number(n).toFixed(2);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ICONS = { wanita: "👗", beg: "👜", kasut: "👠", kanak: "🧸" };
  const NEGERI = ["Johor","Kedah","Kelantan","Melaka","Negeri Sembilan","Pahang","Perak","Perlis","Pulau Pinang","Selangor","Terengganu","W.P. Kuala Lumpur","W.P. Putrajaya","Sabah","Sarawak","W.P. Labuan"];
  const EAST = ["Sabah", "Sarawak", "W.P. Labuan"];

  // Resize CJ images on their CDN so pages load fast
  const im = (u, w = 600) => !u ? "" : (/cjdropshipping\.com/.test(u) && !u.includes("?"))
    ? `${u}?x-oss-process=image/resize,m_fill,w_${w},h_${Math.round(w * 1.25)}` : u;

  let DB = { categories: [], products: [] };

  // ---------- cart (browser storage; wrapped so private mode still works) ----------
  const store = {
    get() { try { return JSON.parse(localStorage.getItem("corazela_cart") || "[]"); } catch { return []; } },
    set(v) { try { localStorage.setItem("corazela_cart", JSON.stringify(v)); } catch {} renderCount(); },
  };
  let mem = null;
  const cart = () => mem ?? (mem = store.get());
  const saveCart = c => { mem = c; store.set(c); };
  const renderCount = () => { $("#cart-count").textContent = cart().reduce((a, l) => a + l.qty, 0); };

  function addToCart(p, opts, qty) {
    const key = p.id + "|" + JSON.stringify(opts);
    const c = cart().slice();
    const ex = c.find(l => l.key === key);
    if (ex) ex.qty += qty; else c.push({ key, id: p.id, name: p.name, price: p.price, img: p.img, opts, qty });
    saveCart(c);
    toast("Ditambah ke troli ✓");
  }

  function toast(t) {
    const el = $("#toast"); el.textContent = t; el.classList.add("show");
    clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("show"), 1800);
  }

  const waLink = text => C.whatsapp ? `https://wa.me/${C.whatsapp}?text=${encodeURIComponent(text)}` : "#/info/soalan";
  const CH = C.whatsapp ? "WhatsApp" : "emel";
  const waA = (text, label) => C.whatsapp ? `<a style="color:var(--plum);font-weight:600" href="${waLink(text)}" target="_blank" rel="noopener">${label}</a>` : "";

  // ---------- views ----------
  const card = p => `
    <a class="card" href="#/produk/${encodeURIComponent(p.id)}">
      <div class="ph"><img loading="lazy" src="${esc(im(p.img, 500))}" alt="${esc(p.name)}">
        ${p.compare > p.price ? `<span class="tag">-${Math.round((1 - p.price / p.compare) * 100)}%</span>` : ""}</div>
      <h3>${esc(p.name)}</h3>
      <div class="price"><b>${RM(p.price)}</b>${p.compare > p.price ? `<s>${RM(p.compare)}</s>` : ""}</div>
    </a>`;

  const emptyCat = c => `<div class="empty"><b>Koleksi ${esc(c?.name || "")} akan datang</b>
    Produk baharu sedang ditambah. ${C.whatsapp ? "Mahu sesuatu yang khusus? " + waA("Hai CORAZELA, saya mencari " + (c?.name || "produk") + ".", "WhatsApp kami") + "." : ""}</div>`;

  function home() {
    const hero = DB.products.find(p => p.id === DB.hero) || DB.products[0];
    const catTiles = DB.categories.map(c => {
      const first = DB.products.find(p => p.cat === c.id);
      return `<a class="cat" href="#/kategori/${c.id}">
        ${first ? `<img loading="lazy" src="${esc(im(first.img, 500))}" alt="">` : `<span class="ico">${ICONS[c.id] || "✦"}</span>`}
        <span class="t"><b>${esc(c.name)}</b><small>${esc(c.blurb)}</small></span></a>`;
    }).join("");
    const fresh = DB.products.slice(0, 8);
    app.innerHTML = `
      <div class="wrap">
        <section class="hero">
          <div>
            <div class="eyebrow">Koleksi Baharu · ${new Date().getFullYear()}</div>
            <h1>Gaya anggun,<br>harga mesra.</h1>
            <p>Baju wanita, beg tangan, kasut dan pakaian si kecil, dipilih khas untuk anda. Pesan dalam beberapa klik, sampai di pintu rumah.</p>
            <a class="cta" href="#/kategori/wanita">Beli Sekarang →</a>
            <div class="badges"><span>Hantar seluruh Malaysia</span><span>${C.checkoutUrl || !C.whatsapp ? "Bayar FPX, kad & e-wallet" : "Pesan mudah via WhatsApp"}</span><span>Tukar saiz dibantu</span></div>
          </div>
          <div class="hero-art">${hero ? `<img src="${esc(im(hero.img, 800))}" alt="${esc(hero.name)}">` : ""}</div>
        </section>
        <section class="sec"><div class="sec-h"><h2>Beli ikut kategori</h2></div><div class="cats">${catTiles}</div></section>
        <section class="sec"><div class="sec-h"><h2>Pilihan terbaru</h2><a href="#/kategori/semua">Lihat semua →</a></div>
          ${fresh.length ? `<div class="grid">${fresh.map(card).join("")}</div>` : emptyCat()}</section>
        <section class="trust">
          <div><b>Penghantaran</b>Percuma untuk pesanan ${RM(C.shipping.freeAbove)} ke atas.</div>
          <div><b>${C.checkoutUrl ? "Bayaran selamat" : "Pesan mudah"}</b>${C.checkoutUrl ? "Kad, FPX & e-wallet melalui Stripe." : "Isi alamat, sahkan melalui WhatsApp."}</div>
          <div><b>Saiz tak muat?</b>Kami bantu tukar, lihat polisi pemulangan.</div>
          <div><b>Khidmat pelanggan</b>${C.whatsapp ? "Balas di WhatsApp setiap hari." : "Kami sedia membantu setiap hari."}</div>
        </section>
      </div>`;
  }

  function category(id) {
    const all = id === "semua";
    const c = DB.categories.find(x => x.id === id);
    const list = all ? DB.products : DB.products.filter(p => p.cat === id);
    app.innerHTML = `<div class="wrap">
      <div class="crumb"><a href="#/">Utama</a> / ${all ? "Semua produk" : esc(c?.name)}</div>
      <section class="sec"><div class="sec-h"><h2>${all ? "Semua produk" : esc(c?.name)}</h2><span style="color:var(--muted);font-size:14px">${list.length} produk</span></div>
      <div class="filters">
        <a class="chip ${all ? "on" : ""}" href="#/kategori/semua">Semua</a>
        ${DB.categories.map(x => `<a class="chip ${x.id === id ? "on" : ""}" href="#/kategori/${x.id}">${esc(x.name)}</a>`).join("")}
      </div>
      ${list.length ? `<div class="grid">${list.map(card).join("")}</div>` : emptyCat(c)}</section></div>`;
  }

  function product(id) {
    const p = DB.products.find(x => x.id === id);
    if (!p) { app.innerHTML = `<div class="wrap sec">${emptyCat()}</div>`; return; }
    const imgs = [p.img, ...(p.images || [])].filter((v, i, a) => v && a.indexOf(v) === i);
    const opts = p.options || {};
    const sel = Object.fromEntries(Object.entries(opts).map(([k, v]) => [k, v.length === 1 ? v[0] : null]));
    let qty = 1;
    const c = DB.categories.find(x => x.id === p.cat);
    const related = DB.products.filter(x => x.cat === p.cat && x.id !== p.id).slice(0, 4);
    app.innerHTML = `<div class="wrap">
      <div class="crumb"><a href="#/">Utama</a> / <a href="#/kategori/${p.cat}">${esc(c?.name)}</a> / ${esc(p.name)}</div>
      <section class="pd">
        <div class="gal"><div class="main"><img id="mainimg" src="${esc(im(imgs[0], 900))}" alt="${esc(p.name)}"></div>
          ${imgs.length > 1 ? `<div class="thumbs">${imgs.map((u, i) => `<img data-u="${esc(u)}" class="${i ? "" : "on"}" src="${esc(im(u, 160))}" alt="">`).join("")}</div>` : ""}</div>
        <div>
          <div class="eyebrow">${esc(c?.name)}</div>
          <h1>${esc(p.name)}</h1>
          <div class="price" style="margin-top:12px"><b>${RM(p.price)}</b>${p.compare > p.price ? `<s>${RM(p.compare)}</s><span class="save">JIMAT ${RM(p.compare - p.price)}</span>` : ""}</div>
          ${Object.entries(opts).map(([k, v]) => `<div class="opt"><label>${esc(k)}</label><div class="chips" data-k="${esc(k)}">
            ${v.map(o => `<button type="button" class="${sel[k] === o ? "on" : ""}" data-v="${esc(o)}">${esc(o)}</button>`).join("")}</div></div>`).join("")}
          <div class="opt"><label>Kuantiti</label><div class="qty"><button id="qm">−</button><span id="qv">1</span><button id="qp">+</button></div></div>
          <div class="buy"><button class="cta ghost" id="add">Tambah ke Troli</button><button class="cta" id="now">Beli Sekarang</button></div>
          <div class="perks"><div>🚚 ${esc(C.deliveryNote)}</div><div>${C.checkoutUrl ? "🔒 Bayaran selamat: kad, FPX & e-wallet" : "💬 Pesanan disahkan melalui " + CH}</div><div>🔁 Saiz tak muat? Lihat <a href="#/info/pemulangan" style="color:var(--plum)">polisi tukar</a></div></div>
          ${p.desc ? `<p class="desc">${esc(p.desc)}</p>` : ""}
        </div>
      </section>
      ${related.length ? `<section class="sec"><div class="sec-h"><h2>Anda mungkin suka</h2></div><div class="grid">${related.map(card).join("")}</div></section>` : ""}
    </div>`;
    app.querySelectorAll(".thumbs img").forEach(t => t.onclick = () => {
      $("#mainimg").src = im(t.dataset.u, 900);
      app.querySelectorAll(".thumbs img").forEach(x => x.classList.toggle("on", x === t));
    });
    app.querySelectorAll(".chips").forEach(g => g.onclick = e => {
      const b = e.target.closest("button"); if (!b) return;
      sel[g.dataset.k] = b.dataset.v;
      g.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b));
    });
    $("#qm").onclick = () => { qty = Math.max(1, qty - 1); $("#qv").textContent = qty; };
    $("#qp").onclick = () => { qty = Math.min(20, qty + 1); $("#qv").textContent = qty; };
    const ok = () => {
      const miss = Object.keys(sel).find(k => !sel[k]);
      if (miss) { toast("Sila pilih " + miss); return false; }
      addToCart(p, { ...sel }, qty); return true;
    };
    $("#add").onclick = ok;
    $("#now").onclick = () => { if (ok()) location.hash = "#/troli"; };
  }

  function shipFee(sub, negeri) {
    if (!sub) return 0;
    if (sub >= C.shipping.freeAbove) return 0;
    return EAST.includes(negeri) ? C.shipping.sabahSarawak : C.shipping.semenanjung;
  }

  function checkout() {
    const c = cart();
    if (!c.length) {
      app.innerHTML = `<div class="wrap sec"><div class="empty"><b>Troli anda kosong</b>Jom cari sesuatu yang cantik.<br><a class="cta" href="#/kategori/semua">Lihat produk</a></div></div>`;
      return;
    }
    const sub = c.reduce((a, l) => a + l.price * l.qty, 0);
    app.innerHTML = `<div class="wrap"><section class="co">
      <div class="box"><h2>Troli anda</h2>
        ${c.map((l, i) => `<div class="line"><img src="${esc(im(l.img, 160))}" alt="">
          <div><b style="font-weight:600">${esc(l.name)}</b><small>${Object.entries(l.opts).map(([k, v]) => esc(k + ": " + v)).join(" · ")} · Kuantiti ${l.qty}</small>
          <button class="rm" data-i="${i}">Buang</button></div><b>${RM(l.price * l.qty)}</b></div>`).join("")}
        ${sub < C.shipping.freeAbove ? `<div class="hint">Tambah ${RM(C.shipping.freeAbove - sub)} lagi untuk penghantaran PERCUMA ✨</div>` : ""}
      </div>
      <div class="box"><h2>Maklumat penghantaran</h2>
        <form class="f" id="cof">
          <label>Nama penuh<input name="nama" required autocomplete="name"></label>
          <div class="two"><label>No. telefon<input name="tel" required inputmode="tel" autocomplete="tel" placeholder="01x-xxxxxxx"></label>
            <label>Emel<input name="email" type="email" ${C.checkoutUrl ? "required" : ""} autocomplete="email" placeholder="untuk resit"></label></div>
          <label>Alamat<textarea name="alamat" rows="2" required autocomplete="street-address"></textarea></label>
          <div class="two"><label>Poskod<input name="poskod" required inputmode="numeric" pattern="[0-9]{5}" autocomplete="postal-code"></label>
            <label>Bandar<input name="bandar" required autocomplete="address-level2"></label></div>
          <label>Negeri<select name="negeri" required><option value="">Pilih negeri</option>${NEGERI.map(n => `<option>${n}</option>`).join("")}</select></label>
          <label>Nota (pilihan)<input name="nota" placeholder="cth: warna alternatif, masa sesuai"></label>
          <div><div class="sum"><span>Jumlah kecil</span><span>${RM(sub)}</span></div>
            <div class="sum"><span>Penghantaran</span><span id="shipv">${sub >= C.shipping.freeAbove ? "PERCUMA" : "Pilih negeri"}</span></div>
            <div class="sum t"><span>Jumlah</span><span id="totv">${RM(sub)}</span></div></div>
          ${C.checkoutUrl
            ? `<button class="cta" id="paybtn" style="justify-content:center;margin-top:6px">🔒 Bayar Sekarang</button>
               <p class="note">Bayaran selamat melalui Stripe: kad debit/kredit, FPX (online banking) & e-wallet. ${esc(C.deliveryNote)}</p>
               <p id="payerr" class="hint" style="display:none"></p>`
            : !C.whatsapp
            ? `<button class="cta" disabled style="justify-content:center;margin-top:6px;opacity:.6;cursor:not-allowed">Pembayaran dibuka tidak lama lagi</button>
               <p class="note">Kedai kami sedang dalam persediaan akhir. Sila kembali sebentar lagi 💐</p>`
            : `<button class="cta" style="justify-content:center;margin-top:6px">Hantar Pesanan via WhatsApp</button>
               <p class="note">Selepas hantar, kami akan sahkan stok & beri arahan bayaran di WhatsApp. ${esc(C.deliveryNote)}</p>`}
        </form></div>
    </section></div>`;
    app.querySelectorAll(".rm").forEach(b => b.onclick = () => { const n = cart().slice(); n.splice(+b.dataset.i, 1); saveCart(n); checkout(); });
    const f = $("#cof");
    f.negeri.onchange = () => {
      const s = shipFee(sub, f.negeri.value);
      $("#shipv").textContent = s ? RM(s) : "PERCUMA";
      $("#totv").textContent = RM(sub + s);
    };
    f.onsubmit = e => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(f));
      if (C.checkoutUrl) { payStripe(d, c); return; }
      if (!C.whatsapp) return;
      const ship = shipFee(sub, d.negeri);
      const id = "CZL" + new Date().toISOString().slice(2, 10).replace(/-/g, "") + Math.random().toString(36).slice(2, 6).toUpperCase();
      const lines = c.map((l, i) => `${i + 1}. ${l.name}${Object.keys(l.opts).length ? " (" + Object.entries(l.opts).map(([k, v]) => k + ": " + v).join(", ") + ")" : ""} x${l.qty} = ${RM(l.price * l.qty)}`);
      const msg = [`🛍️ *PESANAN CORAZELA ${id}*`, "", ...lines, "",
        `Jumlah kecil: ${RM(sub)}`, `Penghantaran: ${ship ? RM(ship) : "PERCUMA"}`, `*JUMLAH: ${RM(sub + ship)}*`, "",
        `Nama: ${d.nama}`, `Tel: ${d.tel}`, `Alamat: ${d.alamat}, ${d.poskod} ${d.bandar}, ${d.negeri}`,
        ...(d.nota ? [`Nota: ${d.nota}`] : []), "", "Sila sahkan pesanan saya. Terima kasih!"].join("\n");
      if (C.orderWebhook) {
        try {
          fetch(C.orderWebhook, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain" },
            body: JSON.stringify({ id, ...d, items: c, subtotal: sub, shipping: ship, total: sub + ship, at: new Date().toISOString() }) });
        } catch {}
      }
      window.open(waLink(msg), "_blank");
      saveCart([]);
      app.innerHTML = `<div class="wrap sec"><div class="empty"><b>Terima kasih, ${esc(d.nama.split(" ")[0])}! 💐</b>
        No. pesanan anda: <b style="display:inline;font-family:inherit;font-size:16px">${id}</b><br>
        Jika WhatsApp tidak terbuka, <a style="color:var(--plum);font-weight:600" href="${waLink(msg)}" target="_blank" rel="noopener">klik di sini</a> untuk hantar pesanan.</div></div>`;
    };
  }

  async function payStripe(d, c) {
    const btn = $("#paybtn"), err = $("#payerr");
    btn.disabled = true; btn.textContent = "Menyambung ke pembayaran…"; err.style.display = "none";
    try {
      const r = await fetch(C.checkoutUrl, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ customer: d, items: c.map(l => ({ id: l.id, opts: l.opts, qty: l.qty })) }) });
      const out = await r.json();
      if (!out.url) throw new Error(out.error || "Gagal memulakan pembayaran.");
      location.href = out.url;
    } catch (e) {
      err.textContent = e.message + " Sila cuba lagi" + (C.whatsapp ? " atau WhatsApp kami." : ".");
      err.style.display = "block"; btn.disabled = false; btn.textContent = "🔒 Bayar Sekarang";
    }
  }

  async function success() {
    const sid = new URLSearchParams(location.search).get("sid") || "";
    app.innerHTML = `<div class="wrap sec"><div class="empty"><b>Mengesahkan bayaran…</b>Sila tunggu sebentar.</div></div>`;
    let out = { paid: false };
    try { if (sid && C.checkoutUrl) out = await (await fetch(C.checkoutUrl + "?sid=" + encodeURIComponent(sid))).json(); } catch {}
    if (out.paid) {
      saveCart([]);
      app.innerHTML = `<div class="wrap sec"><div class="empty"><b>Terima kasih! Bayaran diterima 💐</b>
        No. pesanan: <b style="display:inline;font-family:inherit;font-size:16px">${esc(out.order)}</b><br>
        Resit telah dihantar ke emel anda. ${esc(C.deliveryNote)} Nombor tracking akan dihantar melalui ${CH}.<br>
        <a class="cta" href="#/">Terus membeli-belah</a></div></div>`;
    } else {
      app.innerHTML = `<div class="wrap sec"><div class="empty"><b>Bayaran belum disahkan</b>
        Jika anda sudah membayar, jangan risau. Pesanan akan disemak secara automatik.
        ${C.whatsapp ? "Soalan? " + waA("Hai CORAZELA, saya baru bayar tapi status belum disahkan.", "WhatsApp kami") + "." : ""}<br>
        <a class="cta ghost" href="#/troli">Kembali ke troli</a></div></div>`;
    }
  }

  const INFO = {
    penghantaran: `<h1>Penghantaran</h1>
      <p>Kami menghantar ke seluruh Malaysia. ${esc(C.deliveryNote)}</p>
      <ul><li>Semenanjung: ${RM(C.shipping.semenanjung)}</li><li>Sabah, Sarawak & Labuan: ${RM(C.shipping.sabahSarawak)}</li>
      <li>PERCUMA untuk pesanan ${RM(C.shipping.freeAbove)} ke atas</li></ul>
      <p>Nombor penjejakan akan dihantar melalui ${CH} sebaik sahaja pesanan dipos.</p>`,
    pemulangan: `<h1>Pemulangan & Tukar</h1>
      <p>Kepuasan anda penting bagi kami.</p>
      <h3>Barang rosak / salah hantar</h3><p>Maklumkan kepada kami dalam masa 7 hari selepas terima, bersama gambar atau video unboxing. Kami akan hantar ganti atau pulangkan wang.</p>
      <h3>Saiz tidak muat</h3><p>Hubungi kami melalui ${CH} dalam masa 7 hari. Barang mestilah belum dipakai dan bertag. Kos pos pemulangan ditanggung pelanggan.</p>`,
    soalan: `<h1>Soalan Lazim</h1>
      <details open><summary>Bagaimana cara membuat pesanan?</summary><p>${C.checkoutUrl ? "Pilih produk, tambah ke troli, isi alamat dan tekan \"Bayar Sekarang\". Resit dihantar ke emel anda." : "Pilih produk, tambah ke troli, isi alamat dan tekan \"Hantar Pesanan via WhatsApp\". Kami akan sahkan dan beri arahan bayaran."}</p></details>
      <details><summary>Berapa lama barang sampai?</summary><p>${esc(C.deliveryNote)}</p></details>
      <details><summary>Bagaimana nak pilih saiz?</summary><p>Hantar ukuran badan (dada, pinggang, tinggi) melalui ${CH} dan kami bantu cadangkan saiz.</p></details>
      <details><summary>Cara bayaran?</summary><p>${C.checkoutUrl ? "Bayar terus semasa checkout melalui Stripe: kad debit/kredit, FPX (online banking) atau e-wallet." : "Pindahan bank / DuitNow selepas pesanan disahkan di WhatsApp."}</p></details>`,
  };

  // ---------- router ----------
  function route() {
    const [, view, arg] = (location.hash || "#/").split("/");
    document.querySelectorAll(".links a").forEach(a => a.classList.toggle("on", a.getAttribute("href") === `#/kategori/${arg}`));
    if (view === "kategori") category(decodeURIComponent(arg || "semua"));
    else if (view === "produk") product(decodeURIComponent(arg || ""));
    else if (view === "troli") checkout();
    else if (view === "berjaya") success();
    else if (view === "info" && INFO[arg]) app.innerHTML = `<div class="wrap info">${INFO[arg]}</div>`;
    else home();
    window.scrollTo(0, 0);
  }

  if (C.whatsapp) {
    const hi = waLink("Hai CORAZELA, saya ada soalan.");
    $("#wa-float").href = hi; $("#wa-footer").href = hi;
    $("#wa-float").target = $("#wa-footer").target = "_blank";
  } else { $("#wa-float").remove(); $("#wa-footer").remove(); }
  $("#yr").textContent = new Date().getFullYear();
  renderCount();
  window.addEventListener("hashchange", route);
  fetch("products.json", { cache: "no-cache" }).then(r => r.json()).then(d => { d.products = d.products.filter(p => !p.hidden); DB = d; route(); })
    .catch(() => { app.innerHTML = `<div class="wrap sec"><div class="empty"><b>Maaf</b>Katalog gagal dimuatkan. Sila muat semula.</div></div>`; });
})();
