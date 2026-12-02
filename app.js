(() => {
  const C = window.CORAZELA;
  const $ = (s, el = document) => el.querySelector(s);
  const app = $("#app");
  const RM = n => C.currency + " " + Number(n).toFixed(2);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ICONS = { wanita: "👗", beg: "👜", dompet: "👛", kasut: "👠", kanak: "🧸" };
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
    toast("Added to bag ✓");
  }

  // ---------- akaun (Log masuk dengan Google) ----------
  // Profil disimpan dalam pelayar pelanggan sahaja. Token Google (sah ~1 jam) dihantar ke Apps Script
  // hanya untuk menyemak sejarah pesanan; pelayan mengesahkannya dengan Google sebelum memulangkan data.
  const ls = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
    del(k) { try { localStorage.removeItem(k); } catch {} },
  };
  let user = ls.get("corazela_user", null);
  const jwt = t => { try { return JSON.parse(decodeURIComponent(escape(atob(t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))))); } catch { return null; } };
  const tokenOk = () => user && user.cred && user.exp * 1000 > Date.now() + 60000;
  const addrKey = () => user ? "corazela_addr_" + user.email : null;

  function renderAcct() {
    const b = $("#acct-btn"); if (!b) return;
    b.innerHTML = user && user.picture
      ? `<img src="${esc(user.picture)}" alt="" referrerpolicy="no-referrer" class="avatar">`
      : `<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>`;
  }

  let gisReady = null;
  function loadGIS() {
    if (!C.googleClientId) return Promise.resolve(false);
    return gisReady ??= new Promise(res => {
      const s = document.createElement("script");
      s.src = "https://accounts.google.com/gsi/client"; s.async = true;
      s.onload = () => {
        google.accounts.id.initialize({ client_id: C.googleClientId, callback: onCred, auto_select: true, ux_mode: "popup" });
        res(true);
      };
      s.onerror = () => res(false);
      document.head.appendChild(s);
    });
  }
  function onCred(r) {
    const p = jwt(r.credential); if (!p || !p.email) return;
    user = { name: p.name || p.email, given: p.given_name || "", email: p.email, picture: p.picture || "", cred: r.credential, exp: p.exp };
    ls.set("corazela_user", user); renderAcct();
    toast("Welcome, " + (user.given || user.name.split(" ")[0]) + " 💐");
    route(true);
  }
  async function gButton(el, text = "signin_with") {
    if (!el) return;
    if (!(await loadGIS())) { el.innerHTML = `<p class="note">Sign-in is not available right now.</p>`; return; }
    google.accounts.id.renderButton(el, { theme: "outline", size: "large", shape: "pill", text, logo_alignment: "left", width: Math.min(320, el.clientWidth || 320) });
  }
  function logout() {
    try { google.accounts.id.disableAutoSelect(); } catch {}
    user = null; ls.del("corazela_user"); renderAcct(); toast("You have signed out"); location.hash = "#/";
  }

  function toast(t) {
    const el = $("#toast"); el.textContent = t; el.classList.add("show");
    clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("show"), 1800);
  }

  const waLink = text => C.whatsapp ? `https://wa.me/${C.whatsapp}?text=${encodeURIComponent(text)}` : "#/info/soalan";
  const CH = C.whatsapp ? "WhatsApp" : "email";
  const waA = (text, label) => C.whatsapp ? `<a style="color:var(--plum);font-weight:600" href="${waLink(text)}" target="_blank" rel="noopener">${label}</a>` : "";

  // ---------- views ----------
  const card = p => `
    <a class="card" href="#/produk/${encodeURIComponent(p.id)}">
      <div class="ph"><img loading="lazy" src="${esc(im(p.img, 500))}" alt="${esc(p.name)}">
        ${p.badge ? `<span class="tag">${esc(p.badge)}</span>` : ""}</div>
      <h3>${esc(p.name)}</h3>
      <div class="price"><b>${RM(p.price)}</b>${p.compare > p.price ? `<s>${RM(p.compare)}</s>` : ""}</div>
    </a>`;

  const emptyCat = c => `<div class="empty"><b>${esc(c?.name || "New")} collection coming soon</b>
    New pieces are being added. ${C.whatsapp ? "Looking for something specific? " + waA("Hi CORAZELA, I'm looking for " + (c?.name || "a product") + ".", "WhatsApp us") + "." : ""}</div>`;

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
            <div class="eyebrow">New Collection · ${new Date().getFullYear()}</div>
            <h1>Effortless style,<br>friendly prices.</h1>
            <p>Women's fashion, handbags, shoes and kidswear, hand-picked for you. Order in a few clicks, delivered to your door.</p>
            <a class="cta" href="#/kategori/wanita">Shop Now →</a>
            <div class="badges"><span>Delivery across Malaysia</span><span>${C.checkoutUrl || !C.whatsapp ? "Pay by FPX, card & e-wallet" : "Easy ordering via WhatsApp"}</span><span>Help with size exchanges</span></div>
          </div>
          <div class="hero-art">${hero ? `<img src="${esc(im(hero.img, 800))}" alt="${esc(hero.name)}">` : ""}</div>
        </section>
        <section class="sec"><div class="sec-h"><h2>Shop by category</h2></div><div class="cats">${catTiles}</div></section>
        <section class="sec"><div class="sec-h"><h2>New arrivals</h2><a href="#/kategori/semua">View all →</a></div>
          ${fresh.length ? `<div class="grid">${fresh.map(card).join("")}</div>` : emptyCat()}</section>
        <section class="trust">
          <div><b>Delivery</b>Free on orders of ${RM(C.shipping.freeAbove)} and above.</div>
          <div><b>${C.checkoutUrl ? "Secure payment" : "Easy ordering"}</b>${C.checkoutUrl ? "Card, FPX & e-wallets via Stripe." : "Enter your address, confirm on WhatsApp."}</div>
          <div><b>Wrong size?</b>We'll help you exchange. See our returns policy.</div>
          <div><b>Customer care</b>${C.whatsapp ? "We reply on WhatsApp every day." : "Here to help every day."}</div>
        </section>
      </div>`;
  }

  const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const SORTS = { baru: "Newest", murah: "Price: low to high", mahal: "Price: high to low" };
  let sortBy = "baru";

  function listing({ title, crumb, base, catId, q = "", focus = false }) {
    const c = DB.categories.find(x => x.id === catId);
    app.innerHTML = `<div class="wrap">
      <div class="crumb"><a href="#/">Home</a> / ${crumb}</div>
      <section class="sec"><div class="sec-h"><h2>${title}</h2><span class="count" id="cnt"></span></div>
      <div class="tools">
        <label class="search"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
          <input id="q" type="search" placeholder="Search… e.g. abaya, bag, sneakers" value="${esc(q)}" autocomplete="off"></label>
        <select id="sort" aria-label="Sort">${Object.entries(SORTS).map(([k, v]) => `<option value="${k}" ${k === sortBy ? "selected" : ""}>${v}</option>`).join("")}</select>
      </div>
      <div class="filters">
        <a class="chip ${catId === "semua" ? "on" : ""}" href="#/kategori/semua">All</a>
        ${DB.categories.map(x => `<a class="chip ${x.id === catId ? "on" : ""}" href="#/kategori/${x.id}">${esc(x.name)}</a>`).join("")}
      </div>
      <div id="res"></div></section></div>`;
    const draw = () => {
      const words = norm($("#q").value).split(/\s+/).filter(Boolean);
      let list = base.filter(p => { const h = norm(p.name + " " + (p.desc || "")); return words.every(w => h.includes(w)); });
      if (sortBy === "murah") list = list.slice().sort((a, b) => a.price - b.price);
      if (sortBy === "mahal") list = list.slice().sort((a, b) => b.price - a.price);
      $("#cnt").textContent = list.length + (list.length === 1 ? " item" : " items");
      $("#res").innerHTML = list.length ? `<div class="grid">${list.map(card).join("")}</div>`
        : words.length ? `<div class="empty"><b>No matches</b>Try another word, or <a href="#/kategori/semua" style="color:var(--plum);font-weight:600">browse all products</a>.</div>` : emptyCat(c);
    };
    $("#q").oninput = draw;
    $("#sort").onchange = e => { sortBy = e.target.value; draw(); };
    draw();
    if (focus) $("#q").focus();
  }

  function category(id) {
    const all = id === "semua";
    const c = DB.categories.find(x => x.id === id);
    listing({ title: all ? "All products" : esc(c?.name), crumb: all ? "All products" : esc(c?.name),
      base: all ? DB.products : DB.products.filter(p => p.cat === id), catId: all ? "semua" : id });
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
      <div class="crumb"><a href="#/">Home</a> / <a href="#/kategori/${p.cat}">${esc(c?.name)}</a> / ${esc(p.name)}</div>
      <section class="pd">
        <div class="gal"><div class="main"><img id="mainimg" src="${esc(im(imgs[0], 900))}" alt="${esc(p.name)}"></div>
          ${imgs.length > 1 ? `<div class="thumbs">${imgs.map((u, i) => `<img data-u="${esc(u)}" class="${i ? "" : "on"}" src="${esc(im(u, 160))}" alt="">`).join("")}</div>` : ""}</div>
        <div>
          <div class="eyebrow">${esc(c?.name)}</div>
          <h1>${esc(p.name)}</h1>
          <div class="price" style="margin-top:12px"><b>${RM(p.price)}</b>${p.compare > p.price ? `<s>${RM(p.compare)}</s><span class="save">SAVE ${RM(p.compare - p.price)}</span>` : ""}</div>
          ${Object.entries(opts).map(([k, v]) => `<div class="opt"><label>${esc(k)}</label><div class="chips" data-k="${esc(k)}">
            ${v.map(o => `<button type="button" class="${sel[k] === o ? "on" : ""}" data-v="${esc(o)}">${esc(o)}</button>`).join("")}</div></div>`).join("")}
          <div class="opt"><label>Quantity</label><div class="qty"><button id="qm">−</button><span id="qv">1</span><button id="qp">+</button></div></div>
          <div class="buy"><button class="cta ghost" id="add">Add to Bag</button><button class="cta" id="now">Buy Now</button></div>
          <div class="perks"><div>🚚 ${esc(C.deliveryNote)}${FAST() ? `<br>⚡ Need it sooner? Choose Fast Shipping at checkout (+${RM(C.shipping.fastExtra)}, 7–12 days).` : ""}</div><div>${C.checkoutUrl ? "🔒 Secure payment: card, FPX & e-wallet" : "💬 Orders confirmed via " + CH}</div><div>🔁 Wrong size? See our <a href="#/info/pemulangan" style="color:var(--plum)">exchange policy</a></div></div>
          ${p.desc ? `<p class="desc">${esc(p.desc)}</p>` : ""}
        </div>
      </section>
      ${related.length ? `<section class="sec"><div class="sec-h"><h2>You may also like</h2></div><div class="grid">${related.map(card).join("")}</div></section>` : ""}
    </div>
    <div class="sticky-buy"><div><small>${esc(p.name)}</small><b>${RM(p.price)}</b></div><button class="cta" id="now2">Buy Now</button></div>`;
    app.querySelectorAll(".thumbs img").forEach(t => t.onclick = () => {
      $("#mainimg").src = im(t.dataset.u, 900);
      app.querySelectorAll(".thumbs img").forEach(x => x.classList.toggle("on", x === t));
    });
    // kombinasi yang tiada stok di pembekal (p.na) dipangkah & tidak boleh dibeli
    const NA = new Set(p.na || []);
    const ckey = o => JSON.stringify(Object.fromEntries(Object.keys(o).sort().map(k => [k, o[k]])));
    const isNA = o => Object.values(o).every(Boolean) && NA.has(ckey(o));
    const paintNA = () => app.querySelectorAll(".chips").forEach(g => g.querySelectorAll("button").forEach(x =>
      x.classList.toggle("na", isNA({ ...sel, [g.dataset.k]: x.dataset.v }))));
    app.querySelectorAll(".chips").forEach(g => g.onclick = e => {
      const b = e.target.closest("button"); if (!b) return;
      sel[g.dataset.k] = b.dataset.v;
      g.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b));
      paintNA();
    });
    paintNA();
    $("#qm").onclick = () => { qty = Math.max(1, qty - 1); $("#qv").textContent = qty; };
    $("#qp").onclick = () => { qty = Math.min(20, qty + 1); $("#qv").textContent = qty; };
    const ok = () => {
      const miss = Object.keys(sel).find(k => !sel[k]);
      if (miss) { toast("Please choose a " + miss.toLowerCase()); return false; }
      if (isNA(sel)) { toast("Sorry, this combination is out of stock"); return false; }
      addToCart(p, { ...sel }, qty); return true;
    };
    $("#add").onclick = ok;
    $("#now").onclick = () => { if (ok()) location.hash = "#/troli"; };
    $("#now2").onclick = () => {
      const miss = Object.keys(sel).find(k => !sel[k]);
      if (miss) { $(".opt").scrollIntoView({ behavior: "smooth", block: "center" }); toast("Please choose a " + miss.toLowerCase()); return; }
      if (ok()) location.hash = "#/troli";
    };
  }

  // Standard: RM8 Semenanjung / RM15 Sabah-Sarawak, PERCUMA >= freeAbove. Fast = standard + fastExtra.
  function shipFee(sub, negeri, kaedah) {
    if (!sub) return 0;
    const std = sub >= C.shipping.freeAbove ? 0 : (EAST.includes(negeri) ? C.shipping.sabahSarawak : C.shipping.semenanjung);
    return std + (kaedah === "fast" ? (C.shipping.fastExtra || 0) : 0);
  }
  const FAST = () => C.shipping.fastExtra > 0;

  function checkout() {
    const c = cart();
    if (!c.length) {
      app.innerHTML = `<div class="wrap sec"><div class="empty"><b>Your bag is empty</b>Let's find something lovely.<br><a class="cta" href="#/kategori/semua">Browse products</a></div></div>`;
      return;
    }
    const sub = c.reduce((a, l) => a + l.price * l.qty, 0);
    app.innerHTML = `<div class="wrap"><section class="co">
      <div class="box"><h2>Your bag</h2>
        ${c.map((l, i) => `<div class="line"><img src="${esc(im(l.img, 160))}" alt="">
          <div><b style="font-weight:600">${esc(l.name)}</b><small>${Object.entries(l.opts).map(([k, v]) => esc(k + ": " + v)).join(" · ")} · Qty ${l.qty}</small>
          <button class="rm" data-i="${i}">Remove</button></div><b>${RM(l.price * l.qty)}</b></div>`).join("")}
        ${sub < C.shipping.freeAbove ? `<div class="hint">Add ${RM(C.shipping.freeAbove - sub)} more for FREE delivery ✨</div>` : ""}
      </div>
      <div class="box"><h2>Delivery details</h2>
        ${C.googleClientId ? (user
          ? `<div class="who"><img src="${esc(user.picture)}" alt="" referrerpolicy="no-referrer" class="avatar">Signed in as <b>${esc(user.email)}</b></div>`
          : `<div class="who login-cta"><span>Sign in to fill in your address automatically & track orders</span><div id="gbtn-co"></div></div>`) : ""}
        <form class="f" id="cof">
          <label>Full name<input name="nama" required autocomplete="name"></label>
          <div class="two"><label>Phone number<input name="tel" required inputmode="tel" autocomplete="tel" placeholder="01x-xxxxxxx"></label>
            <label>Email<input name="email" type="email" ${C.checkoutUrl ? "required" : ""} autocomplete="email" placeholder="for your receipt"></label></div>
          <label>Address<textarea name="alamat" rows="2" required autocomplete="street-address"></textarea></label>
          <div class="two"><label>Postcode<input name="poskod" required inputmode="numeric" pattern="[0-9]{5}" autocomplete="postal-code"></label>
            <label>City<input name="bandar" required autocomplete="address-level2"></label></div>
          <label>State<select name="negeri" required><option value="">Choose state</option>${NEGERI.map(n => `<option>${n}</option>`).join("")}</select></label>
          ${FAST() ? `<div class="ship-opts"><span class="lbl">Shipping method</span>
            <label class="ship-opt"><input type="radio" name="kaedah" value="standard" checked>
              <span><b>Standard Shipping</b><small>${esc(C.deliveryNote)}</small></span><em id="fee-std"></em></label>
            <label class="ship-opt"><input type="radio" name="kaedah" value="fast">
              <span><b>⚡ Fast Shipping</b><small>${esc(C.fastNote)}</small></span><em id="fee-fast"></em></label></div>` : ""}
          <label>Note (optional)<input name="nota" placeholder="e.g. alternative colour, best delivery time"></label>
          <div><div class="sum"><span>Subtotal</span><span>${RM(sub)}</span></div>
            <div class="sum"><span id="shipl">Delivery</span><span id="shipv">${sub >= C.shipping.freeAbove ? "FREE" : "Choose state"}</span></div>
            <div class="sum t"><span>Total</span><span id="totv">${RM(sub)}</span></div></div>
          ${C.checkoutUrl
            ? `<button class="cta" id="paybtn" style="justify-content:center;margin-top:6px">🔒 Pay Now</button>
               <p class="note">Secure payment via Stripe: debit/credit card, FPX (online banking) & e-wallets.</p>
               <p id="payerr" class="hint" style="display:none"></p>`
            : !C.whatsapp
            ? `<button class="cta" disabled style="justify-content:center;margin-top:6px;opacity:.6;cursor:not-allowed">Checkout opening soon</button>
               <p class="note">We're putting the finishing touches on our store. Please check back shortly 💐</p>`
            : `<button class="cta" style="justify-content:center;margin-top:6px">Send Order via WhatsApp</button>
               <p class="note">Once sent, we'll confirm stock and share payment details on WhatsApp. ${esc(C.deliveryNote)}</p>`}
        </form></div>
    </section></div>`;
    app.querySelectorAll(".rm").forEach(b => b.onclick = () => { const n = cart().slice(); n.splice(+b.dataset.i, 1); saveCart(n); checkout(); });
    const f = $("#cof");
    const upd = () => {
      const k = FAST() ? f.kaedah.value : "standard", n = f.negeri.value;
      if (FAST()) {
        const std = shipFee(sub, n, "standard"), fast = shipFee(sub, n, "fast");
        $("#fee-std").textContent = !n && sub < C.shipping.freeAbove ? "from " + RM(C.shipping.semenanjung) : std ? RM(std) : "FREE";
        $("#fee-fast").textContent = !n && sub < C.shipping.freeAbove ? "+ " + RM(C.shipping.fastExtra) : RM(fast);
        app.querySelectorAll(".ship-opt").forEach(o => o.classList.toggle("on", o.querySelector("input").checked));
      }
      $("#shipl").textContent = k === "fast" ? "Fast Shipping" : "Delivery";
      if (!n && sub < C.shipping.freeAbove) { $("#shipv").textContent = "Choose state"; $("#totv").textContent = RM(sub); return; }
      const s = shipFee(sub, n, k);
      $("#shipv").textContent = s ? RM(s) : "FREE";
      $("#totv").textContent = RM(sub + s);
    };
    f.negeri.onchange = upd;
    if (FAST()) app.querySelectorAll('input[name="kaedah"]').forEach(r => r.onchange = upd);
    upd();
    if (user) {
      const saved = ls.get(addrKey(), {});
      const pre = { nama: user.name, email: user.email, ...saved };
      ["nama", "tel", "email", "alamat", "poskod", "bandar", "negeri"].forEach(k => { if (pre[k] && !f[k].value) f[k].value = pre[k]; });
      if (f.negeri.value) f.negeri.onchange();
    } else gButton($("#gbtn-co"), "continue_with");
    f.onsubmit = e => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(f));
      if (user) ls.set(addrKey(), { nama: d.nama, tel: d.tel, alamat: d.alamat, poskod: d.poskod, bandar: d.bandar, negeri: d.negeri });
      if (C.checkoutUrl) { payStripe(d, c); return; }
      if (!C.whatsapp) return;
      const ship = shipFee(sub, d.negeri, d.kaedah);
      const id = "CZL" + new Date().toISOString().slice(2, 10).replace(/-/g, "") + Math.random().toString(36).slice(2, 6).toUpperCase();
      const lines = c.map((l, i) => `${i + 1}. ${l.name}${Object.keys(l.opts).length ? " (" + Object.entries(l.opts).map(([k, v]) => k + ": " + v).join(", ") + ")" : ""} x${l.qty} = ${RM(l.price * l.qty)}`);
      const msg = [`🛍️ *CORAZELA ORDER ${id}*`, "", ...lines, "",
        `Subtotal: ${RM(sub)}`, `${d.kaedah === "fast" ? "Fast Shipping" : "Delivery"}: ${ship ? RM(ship) : "FREE"}`, `*TOTAL: ${RM(sub + ship)}*`, "",
        `Name: ${d.nama}`, `Phone: ${d.tel}`, `Address: ${d.alamat}, ${d.poskod} ${d.bandar}, ${d.negeri}`,
        ...(d.nota ? [`Note: ${d.nota}`] : []), "", "Please confirm my order. Thank you!"].join("\n");
      if (C.orderWebhook) {
        try {
          fetch(C.orderWebhook, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain" },
            body: JSON.stringify({ id, ...d, items: c, subtotal: sub, shipping: ship, total: sub + ship, at: new Date().toISOString() }) });
        } catch {}
      }
      window.open(waLink(msg), "_blank");
      saveCart([]);
      app.innerHTML = `<div class="wrap sec"><div class="empty"><b>Thank you, ${esc(d.nama.split(" ")[0])}! 💐</b>
        Your order number: <b style="display:inline;font-family:inherit;font-size:16px">${id}</b><br>
        If WhatsApp didn't open, <a style="color:var(--plum);font-weight:600" href="${waLink(msg)}" target="_blank" rel="noopener">tap here</a> to send your order.</div></div>`;
    };
  }

  async function payStripe(d, c) {
    const btn = $("#paybtn"), err = $("#payerr");
    btn.disabled = true; btn.textContent = "Connecting to payment…"; err.style.display = "none";
    try {
      const r = await fetch(C.checkoutUrl, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ customer: d, items: c.map(l => ({ id: l.id, opts: l.opts, qty: l.qty })) }) });
      const out = await r.json();
      if (!out.url) throw new Error(out.error || "Could not start payment.");
      location.href = out.url;
    } catch (e) {
      err.textContent = e.message + " Please try again" + (C.whatsapp ? " or WhatsApp us." : ".");
      err.style.display = "block"; btn.disabled = false; btn.textContent = "🔒 Pay Now";
    }
  }

  async function success() {
    const sid = new URLSearchParams(location.search).get("sid") || "";
    app.innerHTML = `<div class="wrap sec"><div class="empty"><b>Confirming your payment…</b>Please wait a moment.</div></div>`;
    let out = { paid: false };
    try { if (sid && C.checkoutUrl) out = await (await fetch(C.checkoutUrl + "?sid=" + encodeURIComponent(sid))).json(); } catch {}
    if (out.paid) {
      saveCart([]);
      app.innerHTML = `<div class="wrap sec"><div class="empty"><b>Thank you! Payment received 💐</b>
        Order number: <b style="display:inline;font-family:inherit;font-size:16px">${esc(out.order)}</b><br>
        Your receipt has been emailed to you. ${esc(C.deliveryNote)} We'll send your tracking number by ${CH}.<br>
        ${user ? `<a class="cta ghost" href="#/akaun">View my orders</a> ` : ""}<a class="cta" href="#/">Continue shopping</a></div></div>`;
    } else {
      app.innerHTML = `<div class="wrap sec"><div class="empty"><b>Payment not confirmed yet</b>
        If you've already paid, don't worry. Your order will be checked automatically.
        ${C.whatsapp ? "Questions? " + waA("Hi CORAZELA, I just paid but my order isn't confirmed yet.", "WhatsApp us") + "." : ""}<br>
        <a class="cta ghost" href="#/troli">Back to bag</a></div></div>`;
    }
  }

  const STATUS = { PAID: ["Order confirmed", "ok"], PENDING: ["Awaiting payment", "wait"], PROCESSING: ["Being packed", "ok"],
    DIHANTAR: ["Shipped", "ok"], SHIPPED: ["Shipped", "ok"], DELIVERED: ["Delivered", "ok"], SELESAI: ["Completed", "ok"], BATAL: ["Cancelled", "no"], CANCELLED: ["Cancelled", "no"] };

  async function account() {
    if (!C.googleClientId) {
      app.innerHTML = `<div class="wrap sec"><div class="empty"><b>Customer accounts coming soon</b>In the meantime, receipts and order updates are sent to your email.</div></div>`;
      return;
    }
    if (!user) {
      app.innerHTML = `<div class="wrap"><section class="acct-in">
        <div class="eyebrow">CORAZELA Account</div><h1>Sign in</h1>
        <p>Use your Google account. No new password to remember.</p>
        <ul class="perk-list"><li>Address filled in automatically at checkout</li><li>See your order history & status</li><li>Faster checkout next time</li></ul>
        <div id="gbtn-acct" class="gbtn"></div>
        <p class="note">We only receive your name, email and profile photo from Google. See our <a href="privacy.html" style="color:var(--plum)">Privacy Policy</a>.</p>
      </section></div>`;
      gButton($("#gbtn-acct"));
      return;
    }
    const a = ls.get(addrKey(), null);
    app.innerHTML = `<div class="wrap"><section class="acct">
      <div class="box prof"><img src="${esc(user.picture)}" alt="" referrerpolicy="no-referrer" class="avatar lg">
        <div><h2>${esc(user.name)}</h2><small>${esc(user.email)}</small></div>
        <button class="cta ghost sm" id="logout">Sign out</button></div>
      <div class="box"><h2>Delivery address</h2>
        ${a ? `<p class="addr">${esc(a.nama)} · ${esc(a.tel)}<br>${esc(a.alamat)}, ${esc(a.poskod)} ${esc(a.bandar)}, ${esc(a.negeri)}</p>
          <button class="linkbtn" id="clr">Remove saved address</button>`
          : `<p class="note" style="margin:0">Your address will be saved automatically after your first order.</p>`}</div>
      <div class="box"><h2>My orders</h2><div id="orders"><p class="note">Loading your orders…</p></div></div>
    </section></div>`;
    $("#logout").onclick = logout;
    if ($("#clr")) $("#clr").onclick = () => { ls.del(addrKey()); account(); };
    const box = $("#orders");
    if (!tokenOk()) {
      box.innerHTML = `<p class="note">Your session has expired. Confirm it's you to see your orders.</p><div id="gbtn-re" class="gbtn"></div>`;
      gButton($("#gbtn-re"), "continue_with");
      return;
    }
    try {
      const r = await fetch(C.checkoutUrl, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action: "orders", token: user.cred }) });
      const out = await r.json();
      if (out.error) throw new Error(out.error);
      const list = out.orders || [];
      box.innerHTML = list.length ? list.map(o => {
        const [label, cls] = STATUS[o.status] || [o.status, "wait"];
        return `<div class="order"><div class="oh"><b>${esc(o.id)}</b><span class="pill ${cls}">${esc(label)}</span></div>
          <small>${esc(new Date(o.at).toLocaleDateString("en-MY", { day: "numeric", month: "short", year: "numeric" }))} · ${RM(o.total)}</small>
          <p>${esc(o.items).replace(/\n/g, "<br>")}</p>${o.tracking ? `<p class="trk">Tracking no.: <b>${esc(o.tracking)}</b> · <a href="https://t.17track.net/en#nums=${encodeURIComponent(o.tracking)}" target="_blank" rel="noopener">Track parcel →</a></p>` : ""}</div>`;
      }).join("") : `<div class="empty sm"><b>No orders yet</b><a class="cta" href="#/kategori/semua">Start shopping</a></div>`;
    } catch (e) {
      box.innerHTML = `<p class="note">Couldn't load your orders right now. Please try again shortly.</p>`;
    }
  }

  const INFO = {
    penghantaran: `<h1>Delivery</h1>
      <p>We deliver across Malaysia. ${esc(C.deliveryNote)}</p>
      <ul><li>Peninsular Malaysia: ${RM(C.shipping.semenanjung)}</li><li>Sabah, Sarawak & Labuan: ${RM(C.shipping.sabahSarawak)}</li>
      <li>FREE standard delivery on orders of ${RM(C.shipping.freeAbove)} and above</li></ul>
      ${FAST() ? `<h3>⚡ Fast Shipping</h3><p>Need it sooner? Choose Fast Shipping at checkout for an extra ${RM(C.shipping.fastExtra)}. ${esc(C.fastNote)}</p>` : ""}
      <p>Your tracking number will be sent by ${CH} as soon as your order ships.</p>`,
    pemulangan: `<h1>Returns & Exchanges</h1>
      <p>Your happiness matters to us.</p>
      <h3>Damaged or wrong item</h3><p>Let us know within 7 days of receiving your order, with photos or an unboxing video. We'll send a replacement or give you a refund.</p>
      <h3>Wrong size</h3><p>Contact us by ${CH} within 7 days. Items must be unworn with tags attached. Return postage is paid by the customer.</p>`,
    soalan: `<h1>FAQ</h1>
      <details open><summary>How do I place an order?</summary><p>${C.checkoutUrl ? "Choose a product, add it to your bag, enter your address and tap \"Pay Now\". Your receipt is emailed to you." : "Choose a product, add it to your bag, enter your address and tap \"Send Order via WhatsApp\". We'll confirm and share payment details."}</p></details>
      <details><summary>How long does delivery take?</summary><p>Standard: ${esc(C.deliveryNote)}${FAST() ? ` Fast Shipping (+${RM(C.shipping.fastExtra)}): ${esc(C.fastNote)}` : ""}</p></details>
      <details><summary>How do I choose my size?</summary><p>Send us your measurements (bust, waist, height) by ${CH} and we'll recommend a size.</p></details>
      <details><summary>How can I pay?</summary><p>${C.checkoutUrl ? "Pay at checkout through Stripe: debit/credit card, FPX (online banking), GrabPay or Google/Apple Pay." : "Bank transfer / DuitNow after your order is confirmed on WhatsApp."}</p></details>
      <details><summary>Do I need an account?</summary><p>No. You can check out as a guest. Signing in with Google simply saves your address and lets you see your orders.</p></details>`,
  };

  // ---------- router ----------
  function route(keepScroll) {
    const [, view, arg] = (location.hash || "#/").split("/");
    document.querySelectorAll(".links a").forEach(a => a.classList.toggle("on", a.getAttribute("href") === `#/kategori/${arg}`));
    document.body.classList.toggle("on-product", view === "produk");
    if (view === "kategori") category(decodeURIComponent(arg || "semua"));
    else if (view === "cari") listing({ title: "Search", crumb: "Search", base: DB.products, catId: "", q: decodeURIComponent(arg || ""), focus: true });
    else if (view === "akaun") account();
    else if (view === "produk") product(decodeURIComponent(arg || ""));
    else if (view === "troli") checkout();
    else if (view === "berjaya") success();
    else if (view === "info" && INFO[arg]) app.innerHTML = `<div class="wrap info">${INFO[arg]}</div>`;
    else home();
    if (keepScroll !== true) window.scrollTo(0, 0);
  }

  if (C.whatsapp) {
    const hi = waLink("Hi CORAZELA, I have a question.");
    $("#wa-float").href = hi; $("#wa-footer").href = hi;
    $("#wa-float").target = $("#wa-footer").target = "_blank";
  } else { $("#wa-float").remove(); $("#wa-footer").remove(); }
  $("#yr").textContent = new Date().getFullYear();
  renderCount();
  if (C.googleClientId) { renderAcct(); if (!user) loadGIS().then(ok => ok && google.accounts.id.prompt()); }
  else $("#acct-btn").remove();
  window.addEventListener("hashchange", () => route());
  fetch("products.json", { cache: "no-cache" }).then(r => r.json()).then(d => { d.products = d.products.filter(p => !p.hidden); DB = d; route(); })
    .catch(() => { app.innerHTML = `<div class="wrap sec"><div class="empty"><b>Sorry</b>The catalogue failed to load. Please refresh the page.</div></div>`; });
})();
