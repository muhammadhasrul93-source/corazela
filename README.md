# CORAZELA — Kedai Dropship (CJ Dropshipping)

Kedai statik: baju wanita, beg, kasut wanita, baju kanak-kanak. Pesanan masuk melalui WhatsApp.

## Fail
- `config.js` — nombor WhatsApp, caj pos, nota penghantaran
- `products.json` — katalog produk (diisi oleh `cj_import.py`)
- `cj_import.py` — tarik produk dari CJ API, kira harga RM
- `index.html`, `style.css`, `app.js` — laman kedai

## Aliran pesanan
Pelanggan → troli → isi alamat → WhatsApp anda terima pesanan lengkap (No. CZL...)
→ anda sahkan & minta bayaran → buat pesanan di CJ dengan alamat pelanggan → hantar no. tracking.

## Tambah produk
    python3 cj_import.py search "women handbag" --limit 15
    python3 cj_import.py add <pid> --cat beg --name "Beg Tote Lembut"

## Uji di komputer
    python3 -m http.server 8080   # buka http://localhost:8080
