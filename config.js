// ===== TETAPAN KEDAI CORAZELA — ubah di sini sahaja =====
window.CORAZELA = {
  storeName: "CORAZELA",
  tagline: "Women's & Kids' Fashion",
  // Nombor WhatsApp untuk terima pesanan (format 60xxxxxxxxx, tanpa + atau -)
  whatsapp: "",
  currency: "RM",
  // Caj penghantaran (RM)
  // fastExtra = tambahan untuk FAST SHIPPING (udara, CJPacket Asia Sensitive) di atas kos standard
  shipping: { semenanjung: 8, sabahSarawak: 15, freeAbove: 150, fastExtra: 15 },
  fastNote: "Estimated delivery 7–12 days (air freight).",
  // URL Web App Apps Script (automation/corazela-checkout.gs) untuk bayaran Stripe.
  // Kosong = pesanan dihantar melalui WhatsApp sahaja.
  checkoutUrl: "https://script.google.com/macros/s/AKfycbxrQjTb7LyjbI6ZLpzdtFGh5NJEvIz4rxRLCPxteF1Y4dXj6Bt-W8qudWjnXnD6pRGPLw/exec",
  // Pilihan: URL Google Apps Script untuk simpan pesanan ke Google Sheet (kosongkan jika tiada)
  orderWebhook: "",
  deliveryNote: "Estimated delivery 15–30 days (international post).",
  // Log masuk dengan Google: OAuth Client ID (jenis "Web application", origin https://corazela.com.my).
  // Kosong = butang log masuk disembunyikan.
  googleClientId: "635203574986-h3op4mrq0m95jbvrqg9e3ba0g9cn80rg.apps.googleusercontent.com",
};
