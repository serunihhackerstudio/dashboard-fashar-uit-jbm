/* Konfigurasi dashboard.
 * trafoDbApi: URL Web app Google Apps Script (apps-script/Code.gs).
 * Kosongkan untuk memakai data statis (data/trafo-mobile-db.js) — mode baca saja.
 */
window.FASHAR_CONFIG = {
  trafoDbApi: "https://script.google.com/macros/s/AKfycbxfPtnq9XK80TBSRASaeeRVOm-q5Uf18OW1hPo3fLBrQpwjnu0l1O85vDLQOta9NbjX3Q/exec",
  /* ID spreadsheet "Monitoring Lifetime Sensor SO2 SF6 Analyzer" agar menu Sensor SO2 live.
   * Isi hanya setelah akses link-nya "Viewer" (config.js bersifat publik). Kosong = memakai salinan data/sensor-so2.js. */
  so2SheetId: "",
  /* Menu yang disembunyikan (tidak dihapus): tidak tampil di menu & Beranda, dan alamatnya (#id)
   * dialihkan ke Beranda. Hapus id dari daftar ini untuk menampilkannya lagi.
   * id: health (Health Index), jar (Asesmen JAR), gi (Asesmen GI). */
  hiddenPages: ["health", "jar", "gi"]
};
