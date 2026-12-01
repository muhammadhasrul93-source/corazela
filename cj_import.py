#!/usr/bin/env python3
"""
CORAZELA — import produk dari CJ Dropshipping (API rasmi) ke products.json

Sediakan sekali:
  1. Log masuk CJ > My CJ > Authorization > API > "Generate" API Key
  2. Simpan dalam fail .env di folder ini:   CJ_API_KEY=xxxxxxxx
     (fail .env TIDAK di-push ke GitHub — lihat .gitignore)

Guna:
  python3 cj_import.py search "women handbag" --cat beg --limit 12
      -> senarai produk (pid, nama, harga USD) untuk anda pilih
  python3 cj_import.py add <pid> --cat beg --name "Beg Tote Kulit Lembut"
      -> tarik butiran penuh (gambar, saiz/warna), kira harga RM, masuk products.json
  python3 cj_import.py auto "women handbag" --cat beg --limit 8
      -> terus masukkan N produk teratas (nama Inggeris; boleh edit kemudian)
  python3 cj_import.py reprice
      -> kira semula harga RM semua produk ikut formula di bawah

Formula harga (ubah ikut margin anda):
  kos RM = (harga CJ USD + anggaran pos USD) x kadar tukaran
  harga jual = kos RM x MARKUP, dibundarkan ke .90
"""
import json, os, sys, time, math, argparse, urllib.request, urllib.parse, pathlib

HERE = pathlib.Path(__file__).resolve().parent
DB = HERE / "products.json"
TOKEN_CACHE = HERE / ".cj_token.json"
API = "https://developers.cjdropshipping.com/api2.0/v1"

USD_TO_MYR = 4.5      # kemas kini ikut kadar semasa
SHIP_USD = 4.0        # anggaran pos CJPacket ke Malaysia sebiji
MARKUP = 1.6          # 1.6 = untung kasar ~37% daripada harga jual
COMPARE_X = 1.45      # harga "sebelum diskaun" yang dipaparkan


def env_key():
    k = os.environ.get("CJ_API_KEY")
    envf = HERE / ".env"
    if not k and envf.exists():
        for line in envf.read_text().splitlines():
            if line.startswith("CJ_API_KEY="):
                k = line.split("=", 1)[1].strip().strip('"')
    if not k:
        sys.exit("Tiada CJ_API_KEY. Letak dalam fail .env (lihat atas fail ini).")
    return k


def http(method, path, body=None, token=None, params=None):
    url = API + path + ("?" + urllib.parse.urlencode(params) if params else "")
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("CJ-Access-Token", token)
    with urllib.request.urlopen(req, timeout=30) as r:
        out = json.loads(r.read())
    time.sleep(1.1)  # had kadar CJ: ~1 permintaan/saat
    if not out.get("result", out.get("success")):
        sys.exit(f"CJ ralat: {out.get('message')} ({out.get('code')})")
    return out["data"]


def token():
    if TOKEN_CACHE.exists():
        t = json.loads(TOKEN_CACHE.read_text())
        if t.get("exp", 0) > time.time() + 3600:
            return t["token"]
    d = http("POST", "/authentication/getAccessToken", {"apiKey": env_key()})
    TOKEN_CACHE.write_text(json.dumps({"token": d["accessToken"], "exp": time.time() + 14 * 86400}))
    return d["accessToken"]


def usd(v):
    """CJ beri harga seperti '3.20' atau '3.20 -- 5.40'; ambil yang tertinggi supaya tak rugi."""
    nums = [float(x) for x in str(v).replace("--", " ").split() if x.replace(".", "", 1).isdigit()]
    return max(nums) if nums else 0.0


def rm_price(u):
    p = (u + SHIP_USD) * USD_TO_MYR * MARKUP
    return math.ceil(p) - 0.1


PRIVATE = HERE / "sources.json"   # link CJ + harga kos: TIDAK dimuat naik (lihat .gitignore)
PRIV_KEYS = ("cj", "pid", "usd", "listed")


def load():
    db = json.loads(DB.read_text())
    priv = json.loads(PRIVATE.read_text()) if PRIVATE.exists() else {}
    for p in db["products"]:
        p.update(priv.get(p["id"], {}))
    return db


def save(db):
    db["updated"] = time.strftime("%Y-%m-%d")
    priv = {}
    for p in db["products"]:
        priv[p["id"]] = {k: p.pop(k) for k in PRIV_KEYS if k in p}
    PRIVATE.write_text(json.dumps(priv, ensure_ascii=False, indent=1))
    DB.write_text(json.dumps(db, ensure_ascii=False, indent=1))


def search(q, limit):
    """Carian kata kunci (listV2). Disusun ikut populariti (berapa banyak kedai senaraikan)."""
    d = http("GET", "/product/listV2", token=token(), params={"keyWord": q, "page": 1, "size": min(limit * 2, 100)})
    out = []
    for blk in d.get("content", []):
        for it in blk.get("productList", []):
            out.append({"pid": it["id"], "productNameEn": it.get("nameEn", ""), "sellPrice": it.get("sellPrice"),
                        "img": it.get("bigImage"), "listed": it.get("listedNum") or 0,
                        "stock": it.get("warehouseInventoryNum") or 0})
    out.sort(key=lambda x: -x["listed"])
    return out[:limit]


def detail(pid):
    return http("GET", "/product/query", token=token(), params={"pid": pid})


def as_list(v):
    if isinstance(v, list):
        return v
    try:
        x = json.loads(v)
        return x if isinstance(x, list) else [v]
    except Exception:
        return [v] if v else []


def to_product(d, cat, name=None):
    variants = d.get("variants") or []
    # variantKey biasanya "Warna-Saiz", productKeyEn = "Color-Size"
    keys = (d.get("productKeyEn") or "").split("-") if d.get("productKeyEn") else []
    label = {"color": "Warna", "colour": "Warna", "size": "Saiz", "style": "Gaya"}
    opts = {}
    for v in variants:
        parts = str(v.get("variantKey") or "").split("-")
        if keys and len(parts) == len(keys):
            for k, val in zip(keys, parts):
                opts.setdefault(label.get(k.strip().lower(), k.strip()), [])
                if val and val not in opts[label.get(k.strip().lower(), k.strip())]:
                    opts[label.get(k.strip().lower(), k.strip())].append(val)
    top = max([usd(v.get("variantSellPrice")) for v in variants] + [usd(d.get("sellPrice"))])
    imgs = as_list(d.get("productImageSet") or d.get("productImage"))
    price = rm_price(top)
    return {
        "id": "cj-" + d["pid"],
        "cat": cat,
        "name": name or d.get("productNameEn", "")[:70],
        "price": price,
        "compare": round(math.ceil(price * COMPARE_X) - 0.1, 2),
        "img": imgs[0] if imgs else "",
        "images": imgs[1:8],
        "options": {k: v[:12] for k, v in opts.items() if v},
        "desc": "",
        "cj": f"https://cjdropshipping.com/product/-p-{d['pid']}.html",
        "pid": d["pid"],
        "usd": top,
    }


def upsert(db, p):
    db["products"] = [x for x in db["products"] if x["id"] != p["id"]] + [p]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["search", "add", "auto", "reprice"])
    ap.add_argument("arg", nargs="?")
    ap.add_argument("--cat", choices=["wanita", "beg", "kasut", "kanak"])
    ap.add_argument("--name")
    ap.add_argument("--limit", type=int, default=12)
    a = ap.parse_args()

    if a.cmd == "search":
        for it in search(a.arg, a.limit):
            u = usd(it.get("sellPrice"))
            print(f"{it['pid']}  USD {u:6.2f} -> RM {rm_price(u):7.2f}  listed:{it['listed']:<5} stok:{it['stock']:<6} {it['productNameEn'][:60]}")
    elif a.cmd in ("add", "auto"):
        if not a.cat:
            sys.exit("Perlu --cat (wanita|beg|kasut|kanak)")
        db = load()
        pids = [a.arg] if a.cmd == "add" else [i["pid"] for i in search(a.arg, a.limit)]
        for pid in pids:
            p = to_product(detail(pid), a.cat, a.name if a.cmd == "add" else None)
            upsert(db, p)
            print(f"+ {p['name'][:50]}  RM {p['price']}  ({len(p['images'])+1} gambar)")
        save(db)
    elif a.cmd == "reprice":
        db = load()
        for p in db["products"]:
            if p.get("usd"):
                p["price"] = rm_price(p["usd"])
                p["compare"] = round(math.ceil(p["price"] * COMPARE_X) - 0.1, 2)
        save(db)
        print("Harga dikemas kini.")


if __name__ == "__main__":
    main()
