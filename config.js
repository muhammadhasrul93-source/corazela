// ===== TETAPAN KEDAI CORAZELA — ubah di sini sahaja =====
window.CORAZELA = {
  storeName: "CORAZELA",
  tagline: "Fesyen Wanita & Si Kecil",
  // Nombor WhatsApp untuk terima pesanan (format 60xxxxxxxxx, tanpa + atau -)
  whatsapp: "",
  currency: "RM",
  // Caj penghantaran (RM)
  shipping: { semenanjung: 8, sabahSarawak: 15, freeAbove: 150 },
  // URL Web App Apps Script (automation/corazela-checkout.gs) untuk bayaran Stripe.
  // Kosong = pesanan dihantar melalui WhatsApp sahaja.
  checkoutUrl: "https://script.google.com/macros/s/AKfycbxrQjTb7LyjbI6ZLpzdtFGh5NJEvIz4rxRLCPxteF1Y4dXj6Bt-W8qudWjnXnD6pRGPLw/exec",
  // Pilihan: URL Google Apps Script untuk simpan pesanan ke Google Sheet (kosongkan jika tiada)
  orderWebhook: "",
  deliveryNote: "Anggaran sampai 15–30 hari (pos antarabangsa).",
  // Log masuk dengan Google: OAuth Client ID (jenis "Web application", origin https://corazela.com.my).
  // Kosong = butang log masuk disembunyikan.
  googleClientId: "",
};
