/* =========================================================
   PENGATURAN — salin Code.gs terbaru & cek versi Apps Script yang aktif
   Isi Code.gs diambil dari file apps-script/Code.gs milik dashboard ini, jadi selalu sama dengan versi dashboard yang sedang dibuka.
   ========================================================= */
(function () {
  const sec = $("#page-setting"); if (!sec) return;
  const S = { code: "", baru: "", aktif: null, err: "", cek: false, memuat: false }; // aktif: null = belum dicek, "" = versi lama tanpa penanda
  const svg = p => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
  const nomor = v => (String(v || "").match(/^[\d.-]+/) || [""])[0];
  const langkah = ["Klik <b>Salin Code.gs</b> di atas.", "Buka spreadsheet <b>DATABASE ALAT BERAT UIT JBM</b> → <b>Extensions → Apps Script</b>.", "Buka file <b>Code.gs</b>, klik di area kodenya, tekan <b>Ctrl+A</b> lalu <b>Ctrl+V</b>, kemudian <b>Ctrl+S</b> untuk menyimpan.",
    "Pilih <b>Deploy → Manage deployments</b>, klik ikon <b>pensil</b> pada deployment yang sudah ada (jangan <i>New deployment</i>), pilih <b>Version: New version</b>, lalu <b>Deploy</b>.", "Kembali ke halaman ini dan klik <b>Cek versi</b>. Statusnya harus menjadi <b>Sudah terbaru</b>."];
  sec.innerHTML = `<div class="card st-card"><div class="card-head"><div><h3>Apps Script (Code.gs)</h3><p>Penghubung dashboard dengan Google Sheets dan Google Drive</p></div><span id="stBadge"></span></div>
    <div class="card-body"><dl class="st-ver"><div><dt>Versi terbaru</dt><dd id="stBaru"></dd></div><div><dt>Versi yang aktif</dt><dd id="stAktif"></dd></div></dl>
     <div class="st-act"><button type="button" class="btn primary" id="stCopy">${svg('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>')}<span>Salin Code.gs</span></button>
      <button type="button" class="btn ghost" id="stCek">${svg('<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8M21 3v5h-5"/>')}Cek versi</button></div>
     <p class="st-msg" id="stMsg" role="status" aria-live="polite"></p>
     <h4>Cara memasang</h4><ol class="st-steps">${langkah.map(l => `<li>${l}</li>`).join("")}</ol>
     <p class="muted sm">Kode akses edit tidak ada di dalam Code.gs. Kode itu tersimpan di Script Properties dan tidak berubah saat Code.gs diganti.</p></div></div>`;

  function render() {
    $("#stBaru").textContent = S.baru || (S.memuat ? "Memuat…" : "Tidak dapat dimuat");
    $("#stAktif").textContent = S.cek ? "Memeriksa…" : !TDB_API ? "Apps Script belum diatur di config.js" : S.err ? S.err : S.aktif === null ? "Belum diperiksa" : S.aktif || "Versi lama (tanpa nomor versi)";
    const tahu = !S.cek && !S.err && S.aktif !== null && S.baru, sama = tahu && nomor(S.aktif) === nomor(S.baru);
    $("#stBadge").innerHTML = !tahu ? "" : sama ? `<span class="badge ok">Sudah terbaru</span>` : `<span class="badge warn">Perlu diperbarui</span>`;
    $("#stCopy").disabled = S.memuat; $("#stCek").disabled = S.cek || !TDB_API;
  }
  const pesan = (t, buruk) => { const m = $("#stMsg"); m.textContent = t || ""; m.classList.toggle("bad", !!buruk); };
  async function muat() {
    S.memuat = true; render();
    try {
      const r = await fetch("apps-script/Code.gs", { cache: "no-store" }), t = await r.text(), v = t.match(/const CODE_VERSION = '([^']+)'/);
      if (!r.ok || !v) throw new Error();
      S.code = t; S.baru = v[1];
    } catch (e) { S.code = ""; S.baru = ""; }
    S.memuat = false; render();
  }
  async function cek() {
    if (!TDB_API) return;
    S.cek = true; S.err = ""; render();
    try { const j = await (await fetch(`${TDB_API}?action=version`, { cache: "no-store" })).json(); S.aktif = j.version || ""; }
    catch (e) { S.aktif = null; S.err = "Tidak dapat dihubungi"; }
    S.cek = false; render();
  }
  /* Penyalinan harus terjadi langsung saat diklik, jadi isi Code.gs sudah dimuat lebih dulu saat halaman dibuka */
  async function salin(t) {
    try { await navigator.clipboard.writeText(t); return true; } catch (e) { /* coba cara lama */ }
    const a = document.createElement("textarea"); a.value = t; a.readOnly = true; a.style.cssText = "position:fixed;top:0;left:0;opacity:0"; document.body.append(a); a.select(); a.setSelectionRange(0, t.length);
    let ok = false; try { ok = document.execCommand("copy"); } catch (e) { } a.remove(); return ok;
  }
  $("#stCopy").addEventListener("click", async () => {
    if (!S.code) { await muat(); if (!S.code) return pesan("Code.gs tidak dapat dimuat. Periksa koneksi internet, lalu muat ulang halaman ini.", true); }
    if (!await salin(S.code)) return pesan("Browser menolak penyalinan. Izinkan akses clipboard untuk situs ini, lalu klik lagi.", true);
    pesan(`Tersalin: versi ${S.baru}, ${fmt(S.code.trimEnd().split("\n").length)} baris. Sekarang tempel di Apps Script.`);
    const s = $("#stCopy span"); s.textContent = "Tersalin"; setTimeout(() => { s.textContent = "Salin Code.gs"; }, 2500);
  });
  $("#stCek").addEventListener("click", cek);
  const buka = () => { if (location.hash === "#setting") { pesan(""); muat(); cek(); } };
  addEventListener("hashchange", buka);
  window.PAGE_UPDATED = window.PAGE_UPDATED || {};
  window.PAGE_UPDATED.setting = () => ({ label: "Pengaturan" });
  render(); buka(); if (location.hash === "#setting") setUpdated("setting");
})();
