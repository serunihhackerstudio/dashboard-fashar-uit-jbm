/* =========================================================
   ANOMALI ALAT UJI (Alat Berat & Alat Bantu) — monitoring laporan anomali/kerusakan alat uji
   Data: data/anomali-alat-uji.js (tools/xlsx_anomali_to_js.py) dari export SIMANJI "DATA ANOMALI ALAT UJI".
   ========================================================= */
(function () {
  const sec = $("#page-anomali");
  const DOC = window.ANOMALI_ALAT_UJI;
  if (!sec || !DOC) return;
  const svg = p => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
  const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  const tgl = d => { const m = String(d || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${+m[3]} ${BULAN[+m[2] - 1]} ${m[1]}` : (d || "—"); };
  // status verifikasi & tahapan
  const ST = [
    { k: "Menunggu Verifikasi", c: "var(--p2)", d: "Laporan masuk, belum diverifikasi" },
    { k: "Telah Diverifikasi", c: "var(--primary)", d: "Sudah diverifikasi, menunggu evaluasi" },
    { k: "Evaluasi Fashar", c: "var(--violet)", d: "Sudah dievaluasi FASHAR (kode, prioritas, tindak lanjut)" }
  ];
  const stC = s => (ST.find(x => x.k === s) || { c: "var(--text-3)" }).c;
  const KOND_C = { NORMAL: "var(--ok)", RUSAK: "var(--p1)", OBSOLETE: "#64748B", "50%": "var(--p2)" };
  const kondC = k => KOND_C[String(k || "").toUpperCase()] || "var(--text-3)";
  const kondTxt = k => k || "—";
  // nama alat: "THERMOVISI - GARDU INDUK" -> jenis "Thermovisi", penggunaan "Gardu Induk"
  const cap = s => String(s || "").toLowerCase().replace(/(^|[\s/(-])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(Gi|Gis|Gitet|Upt|Ultg|Pdkb|Sf6|Rdc|Avo|Gps|Ct|Pt|Kv|Dc|Ac|Hv|Lv|Mva|Tdr)\b/g, m => m.toUpperCase());
  const jenisOf = n => cap(String(n || "Tanpa nama").split(" - ")[0].trim()) || "Tanpa nama";

  const PRIO = window.anomaliPrioritas || (() => ({ lvl: 3, k: "P3", l: "Sedang", c: "#D97706", kat: "—", alasan: "", notes: [] }));
  const LV = window.ANOMALI_PRIO_LEVELS || {};
  /* ---------- Usulan tindak lanjut (perbaikan / pengadaan)
     Disimpan di Google Sheets "USULAN ANOMALI ALAT UJI (NEW)" lewat Apps Script (GET au_usulan, POST au_set, kode akses edit);
     bila Apps Script belum mendukung, disimpan di browser ini (localStorage) sebagai cadangan. ---------- */
  const US_KEY = "fashar-anomali-usulan-v1";
  const API = typeof TDB_API === "string" ? TDB_API : "";
  const SY = { live: false, loading: false, err: "", updated: null, busy: 0 };
  const LOCAL = (() => { try { return JSON.parse(localStorage.getItem(US_KEY) || "{}") || {}; } catch (e) { return {}; } })();
  const JU = { perbaikan: { l: "Usulan perbaikan", s: "Perbaikan", c: "#0EA5A4" }, pengadaan: { l: "Usulan pengadaan", s: "Pengadaan", c: "#7C3AED" } };
  let US = JSON.parse(JSON.stringify(LOCAL)); // diganti data Sheets setelah dimuat
  const saveLocal = () => { try { localStorage.setItem(US_KEY, JSON.stringify(US)); } catch (e) { toast("Pilihan usulan tidak dapat disimpan di browser ini"); } };
  const keyOf = r => [r.id || "-", r.tgl || "-", r.no].join("|");
  // saran otomatis: pengadaan bila kesimpulan/mitigasi/catatan menyebut alat baru, pengadaan, penggantian alat, atau alat obsolete
  const saranOf = r => /pengadaan|alat (uji )?baru|ganti baru|diganti baru|penggantian alat|ganti alat|alat pengganti baru|usulan alat|minta ganti|obsolete|obsolate/i.test([r.kesimpulan, r.mitigasi, r.catatan, r.tindak].join(" ")) || /obsolete/i.test(r.sesudah || "") ? "pengadaan" : "perbaikan";
  const SEL = new Set();
  const usOf = r => US[r.key] || null;
  const usBadge = r => { const u = usOf(r); return u ? `<span class="an-us" style="--c:${JU[u.jenis].c}">${svg('<path d="M20 6 9 17l-5-5"/>')}${JU[u.jenis].l}</span>` : ""; };
  /* items: [{ key, jenis: "perbaikan"|"pengadaan"|"saran"|null, catatan?, at? }] -> perbarui tampilan dulu, lalu simpan */
  async function commitUsulan(items) {
    const now = new Date().toISOString().slice(0, 10), before = JSON.parse(JSON.stringify(US)), send = [];
    items.forEach(it => {
      const k = it.key;
      if (!it.jenis) { if (US[k]) { delete US[k]; send.push({ key: k, jenis: null }); } return; }
      const r = ROWS.find(x => x.key === k); if (!r) return;
      const j = it.jenis === "saran" ? r.saran : it.jenis;
      US[k] = { jenis: j, catatan: it.catatan != null ? it.catatan : (US[k] && US[k].catatan) || "", at: it.at || (US[k] && US[k].at) || now };
      send.push({ key: k, jenis: j, catatan: US[k].catatan, info: { prioritas: `${r.p.k} ${r.p.l}`, id: r.id, nama: r.nama, merk: [r.merk, r.tipe].filter(Boolean).join(" "), sn: r.sn,
        upt: r.upt, ultg: r.ultg, gi: r.gi, tgl: r.tgl, anomali: r.anomali, kesimpulan: r.kesimpulan, status: r.status } });
    });
    if (!send.length) return true;
    if (!SY.live) { saveLocal(); return true; }
    const token = await askToken(); if (!token) { US = before; render(); return false; }
    SY.busy++; renderSync();
    try {
      const j = await (await fetch(API, { method: "POST", body: JSON.stringify({ token, action: "au_set", items: send }) })).json();
      if (!j.ok) { if (j.code === "auth") tokenForget(true); throw new Error(j.code === "auth" ? "Kode akses edit salah." : (j.error || "Gagal menyimpan ke Google Sheets")); }
      tokenSave(token); applyServer(j); return true;
    } catch (e) { US = before; toast(String(e.message || e)); render(); return false; }
    finally { SY.busy--; renderSync(); }
  }
  const setUsulan = (keys, jenis, catatan) => commitUsulan(keys.map(k => ({ key: k, jenis, catatan })));
  function applyServer(j) {
    US = {}; (j.rows || []).forEach(x => { if (x.key && JU[x.jenis]) US[x.key] = { jenis: x.jenis, catatan: x.catatan || "", at: x.at || "" }; });
    SY.updated = j.updated || null;
  }
  async function loadUsulan(quiet) {
    if (!API) { SY.live = false; return; }
    SY.loading = true; if (!quiet) renderSync();
    try {
      const j = await (await fetch(`${API}${API.includes("?") ? "&" : "?"}action=au_usulan`, { cache: "no-store" })).json();
      if (!j.ok || j.kind !== "au") throw new Error("Apps Script belum diperbarui (fitur usulan belum ada)");
      SY.live = true; SY.err = ""; applyServer(j);
    } catch (e) { SY.live = false; SY.err = String(e.message || e); US = JSON.parse(JSON.stringify(LOCAL)); }
    finally { SY.loading = false; render(); }
  }
  /* kode akses edit: pakai yang tersimpan di komputer ini, atau minta lewat dialog */
  function askToken() {
    const saved = typeof tokenGet === "function" ? tokenGet() : "";
    if (saved) return Promise.resolve(saved);
    return new Promise(res => {
      const d = $("#anTokDlg"), inp = $("#anTokIn");
      inp.value = ""; $("#anTokErr").hidden = true; d.returnValue = ""; d.showModal(); setTimeout(() => inp.focus(), 30);
      const done = v => { d.removeEventListener("close", onClose); $("#anTokForm").onsubmit = null; res(v); };
      const onClose = () => done(d.returnValue === "ok" ? inp.value.trim() : "");
      d.addEventListener("close", onClose);
      $("#anTokForm").onsubmit = e => { e.preventDefault(); if (!inp.value.trim()) { $("#anTokErr").hidden = false; return; } d.close("ok"); };
    });
  }

  const ROWS = DOC.rows.map((r, i) => ({ ...r, i, p: PRIO(r), key: keyOf(r), saran: saranOf(r), upt: r.upt || "Tanpa UPT", jenis: jenisOf(r.nama), pakai: cap((String(r.nama).split(" - ")[1] || "").trim()),
    status: r.status || "Tanpa status", issue: (r.issue || "OPEN").toUpperCase(), thn: String(r.tgl || "").slice(0, 4), bln: String(r.tgl || "").slice(0, 7) }));
  const byId = new Map(); ROWS.forEach(r => { if (r.id) { if (!byId.has(r.id)) byId.set(r.id, []); byId.get(r.id).push(r); } });
  const ULANG = [...byId.entries()].filter(([, v]) => v.length > 1).map(([id, v]) => ({ id, n: v.length, r: v.slice().sort((a, b) => b.tgl.localeCompare(a.tgl)) })).sort((a, b) => b.n - a.n || a.id.localeCompare(b.id));

  const S = { us: "", st: "", issue: "", prio: "", pl: 0, upt: "", ultg: "", jenis: "", thn: "", alat: "", q: "", sort: { k: "pl", dir: 1 }, page: 1, all: false };
  const PER = 20;

  sec.innerHTML = `
   <div class="tdb-bar card ab-bar">
    <div class="tdb-bar-info"><span class="chip sync live"><i class="live-dot"></i>Data ${esc(DOC.sistem || "SIMANJI")}</span><span class="muted sm">Export per ${esc(tgl(DOC.per))} · ${ROWS.length} laporan anomali · file ${esc(DOC.source)}</span></div>
   </div>
   <div class="ab-kpis an-kpis" id="anKpi"></div>

   <div class="card an-flow-card">
    <div class="card-head"><div><h3>Alur penanganan anomali</h3><p>Posisi laporan pada tahap verifikasi & evaluasi · klik tahap untuk memfilter</p></div></div>
    <div class="card-body" id="anFlow"></div>
   </div>

   <div class="card an-prio-card">
    <div class="card-head"><div><h3>Prioritas penanganan</h3><p>Ditentukan otomatis dari isi kolom anomali / kerusakan · issue open saja · klik untuk memfilter tabel</p></div>
     <button type="button" class="btn primary sm" id="anPrioInfo">${svg('<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Z"/><path d="M4 19a2 2 0 0 1 2-2h13M8 7h7M8 11h5"/>')}Panduan penentuan prioritas</button></div>
    <div class="card-body"><div id="anPrio"></div></div>
   </div>

   <div class="an-grid">
    <div class="card"><div class="card-head"><div><h3>Anomali per UPT</h3><p>Dirinci per status verifikasi · klik untuk memfilter</p></div></div><div class="card-body" id="anUpt"></div></div>
    <div class="card"><div class="card-head"><div><h3>Tren laporan anomali</h3><p>Jumlah laporan per bulan (24 bulan terakhir)</p></div></div><div class="card-body" id="anTren"></div></div>
    <div class="card"><div class="card-head"><div><h3>Jenis alat uji terbanyak</h3><p>10 jenis alat dengan laporan anomali terbanyak · klik untuk memfilter</p></div></div><div class="card-body" id="anJenis"></div></div>
    <div class="card"><div class="card-head"><div><h3>Perubahan kondisi alat</h3><p>Kondisi sebelum → sesudah anomali</p></div></div><div class="card-body" id="anKond"></div></div>
   </div>
   <div class="an-grid an-grid-2">
    <div class="card"><div class="card-head"><div><h3>Alat dengan anomali berulang</h3><p>ID alat yang dilaporkan lebih dari sekali · klik untuk melihat riwayatnya</p></div></div><div class="card-body" id="anUlang"></div></div>
    <div class="card"><div class="card-head"><div><h3>Merk alat</h3><p>Merk dengan laporan anomali terbanyak</p></div></div><div class="card-body" id="anMerk"></div></div>
   </div>

   <div class="ab-filters an-filters">
    <div class="ab-chips" id="anSt" role="group" aria-label="Filter status verifikasi"></div>
    <div class="ab-filter-right">
     <select id="anUptSel" aria-label="Filter UPT"></select>
     <select id="anUltgSel" aria-label="Filter ULTG"></select>
     <select id="anThnSel" aria-label="Filter tahun"></select>
     <select id="anUsSel" aria-label="Filter usulan"><option value="">Semua usulan</option><option value="ada">Sudah diusulkan</option><option value="perbaikan">Usulan perbaikan</option><option value="pengadaan">Usulan pengadaan</option><option value="belum">Belum diusulkan</option></select>
     <div class="search"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="anSearch" type="search" placeholder="Cari alat, ID, SN, anomali, GI…" aria-label="Cari laporan anomali"></div>
    </div>
   </div>
   <p class="muted ab-shown" id="anShown"></p>
   <div class="an-bulk" id="anBulk" hidden></div>
   <div class="card">
    <div class="table-wrap ab-table an-table"><table class="table"><thead id="anHead"></thead><tbody id="anRows"></tbody></table><div class="empty" id="anEmpty" hidden>Tidak ada laporan yang cocok dengan filter.</div></div>
    <div class="card-foot tdb-foot"><span class="muted" id="anCount"></span><span class="te-pager an-pager" id="anPager"></span></div>
   </div>

   <div class="card an-us-card" id="anUsCard">
    <div class="card-head"><div><h3>Daftar usulan tindak lanjut</h3><p>Alat yang dipilih untuk diusulkan <b>perbaikan</b> atau <b>pengadaan</b> · pedoman penyesuaian di SIMANJI</p><div class="an-us-sync" id="anUsSync"></div></div>
     <div class="an-us-act">
      <button type="button" class="btn ghost sm" id="anUsReload" title="Muat ulang usulan dari Google Sheets">${svg('<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8M21 3v5h-5"/>')}Muat ulang</button>
      <button type="button" class="btn primary sm" id="anUsXlsx">${svg('<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>')}Unduh Excel</button>
      <button type="button" class="btn ghost sm" id="anUsCopy">${svg('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>')}Salin tabel</button>
      <label class="btn ghost sm" title="Muat kembali daftar usulan dari file Excel hasil unduhan">${svg('<path d="M12 21V9M7 14l5-5 5 5M5 3h14"/>')}Impor Excel<input type="file" id="anUsImport" accept=".xlsx" hidden></label>
      <button type="button" class="btn ghost sm an-danger" id="anUsClear">Hapus semua</button></div></div>
    <div class="card-body"><div class="an-us-mig" id="anUsMig" hidden><span id="anUsMigTxt"></span><button type="button" class="btn primary sm" id="anUsMigrate">Kirim ke Google Sheets</button></div><div id="anUsBody"></div></div>
   </div>`;

  document.body.insertAdjacentHTML("beforeend", `<dialog class="modal an-tok-dlg" id="anTokDlg" aria-labelledby="anTokTitle"><form class="modal-wrap" id="anTokForm" method="dialog">
   <header class="modal-head"><div><h3 id="anTokTitle">Kode akses edit</h3><p>Diperlukan untuk menyimpan usulan ke Google Sheets</p></div><button class="icon-btn" type="button" onclick="this.closest('dialog').close()" aria-label="Tutup">${svg('<path d="M6 6l12 12M18 6 6 18"/>')}</button></header>
   <div class="modal-body"><label class="fld"><span>Kode akses edit</span><input type="password" id="anTokIn" autocomplete="new-password" placeholder="Kode dari admin"></label><p class="form-err" id="anTokErr" hidden>Masukkan kode akses.</p><p class="muted sm">Cukup sekali — kode akan diingat di komputer ini (sama dengan menu lain).</p></div>
   <footer class="modal-foot"><div class="modal-btns"><button class="btn ghost" type="button" onclick="this.closest('dialog').close()">Batal</button><button class="btn primary" type="submit">Simpan usulan</button></div></footer></form></dialog>`);
  document.body.insertAdjacentHTML("beforeend", `<dialog class="modal modal-lg" id="anDialog" aria-labelledby="anDlgTitle"><div class="modal-wrap">
   <header class="modal-head"><div><h3 id="anDlgTitle"></h3><p id="anDlgSub"></p></div><button class="icon-btn" type="button" onclick="this.closest('dialog').close()" aria-label="Tutup">${svg('<path d="M6 6l12 12M18 6 6 18"/>')}</button></header>
   <div class="modal-body" id="anDlgBody"></div>
   <footer class="modal-foot"><div class="modal-btns"><button class="btn primary" type="button" onclick="this.closest('dialog').close()">Tutup</button></div></footer></div></dialog>`);

  const stBadge = s => `<span class="badge an-st" style="--c:${stC(s)}">${esc(s)}</span>`;
  const issueBadge = s => `<span class="badge ${s === "CLOSE" ? "ok" : "warn"}">${s === "CLOSE" ? "Close" : "Open"}</span>`;
  const kondPair = r => `<span class="an-kond"><i style="--c:${kondC(r.sebelum)}">${esc(kondTxt(r.sebelum))}</i>${svg('<path d="M5 12h14M13 6l6 6-6 6"/>')}<i style="--c:${kondC(r.sesudah)}">${esc(kondTxt(r.sesudah))}</i></span>`;

  /* ---------- Filter ---------- */
  function filtered(skip) {
    const q = S.q.trim().toLowerCase();
    return ROWS.filter(r => (skip === "st" || !S.st || r.status === S.st) && (!S.issue || r.issue === S.issue) && (!S.prio || r.prioritas === S.prio)
      && (skip === "upt" || !S.upt || r.upt === S.upt) && (!S.ultg || r.ultg === S.ultg) && (skip === "jenis" || !S.jenis || r.jenis === S.jenis)
      && (!S.us || (S.us === "ada" ? !!US[r.key] : S.us === "belum" ? !US[r.key] : (US[r.key] && US[r.key].jenis === S.us)))
      && (!S.thn || r.thn === S.thn) && (!S.alat || r.id === S.alat) && (skip === "pl" || !S.pl || r.p.lvl === S.pl)
      && (!q || [r.id, r.nama, r.merk, r.tipe, r.sn, r.upt, r.ultg, r.gi, r.anomali, r.kronologi, r.mitigasi, r.kesimpulan, r.kode, r.catatan].join(" ").toLowerCase().includes(q)));
  }

  /* ---------- KPI & alur ---------- */
  function renderKpi() {
    const n = ROWS.length, c = s => ROWS.filter(r => r.status === s).length, close = ROWS.filter(r => r.issue === "CLOSE").length, tinggi = ROWS.filter(r => /tinggi/i.test(r.prioritas)).length;
    const rusak = ROWS.filter(r => /rusak/i.test(r.sesudah)).length;
    const K = [
      ["Total laporan anomali", n, "alert", "primary", `${byId.size} alat · ${ULANG.length} alat berulang`, { st: "", issue: "", prio: "" }],
      ["Menunggu verifikasi", c("Menunggu Verifikasi"), "pulse", "p2", `${Math.round(c("Menunggu Verifikasi") / n * 100)}% dari total laporan`, { st: "Menunggu Verifikasi" }],
      ["Telah diverifikasi", c("Telah Diverifikasi"), "check", "primary", "Menunggu evaluasi FASHAR", { st: "Telah Diverifikasi" }],
      ["Evaluasi FASHAR", c("Evaluasi Fashar"), "shield", "violet", `${tinggi} prioritas tinggi`, { st: "Evaluasi Fashar" }],
      ["Issue close", close, "doc", "p3", `${n - close} issue masih open`, { issue: "CLOSE" }],
      ["Kondisi rusak setelah anomali", rusak, "wrench", "p1", `${Math.round(rusak / n * 100)}% alat dilaporkan rusak`, null]
    ];
    $("#anKpi").innerHTML = K.map(([l, v, ic, t, sub, f], i) => `<div class="card kpi tone-${t}${f ? " an-kpi-click" : ""}${f && isOn(f) ? " on" : ""}"${f ? ` data-kpi="${i}" role="button" tabindex="0" title="Klik untuk memfilter tabel"` : ""}><div class="kpi-icon">${icon(ic)}</div><div><div class="kpi-label">${l}</div><div class="kpi-value">${fmt(v)}</div><div class="kpi-sub">${esc(sub)}</div></div></div>`).join("");
    $("#anKpi").__f = K.map(k => k[5]);
    const steps = [{ k: "", l: "Laporan masuk", n, c: "var(--text-2)", d: "Seluruh laporan anomali di SIMANJI" }, ...ST.map(s => ({ k: s.k, l: s.k, n: c(s.k), c: s.c, d: s.d })), { k: "CLOSE", l: "Issue close", n: close, c: "var(--ok)", d: "Anomali selesai ditangani" }];
    $("#anFlow").innerHTML = `<div class="an-flow">${steps.map((s, i) => `<button type="button" class="an-step${(s.k === "CLOSE" ? S.issue === "CLOSE" : s.k && S.st === s.k) ? " on" : ""}" ${s.k === "CLOSE" ? 'data-issue="CLOSE"' : `data-st="${esc(s.k)}"`} style="--c:${s.c}">
        <span class="an-step-no">${i + 1}</span><b>${fmt(s.n)}</b><span class="an-step-l">${esc(s.l)}</span><small>${esc(s.d)}</small>
        <i class="an-step-bar"><i style="width:${n ? s.n / n * 100 : 0}%"></i></i><em>${n ? Math.round(s.n / n * 100) : 0}%</em></button>`).join("")}</div>`;
  }
  const isOn = f => Object.entries(f).every(([k, v]) => S[k] === v) && Object.values(f).some(Boolean);

  /* ---------- Prioritas ---------- */
  const prioBadge = r => `<span class="an-prio" style="--c:${r.p.c}" title="${esc(r.p.d || "")}"><b>${r.p.k}</b>${esc(r.p.l)}</span>`;
  function renderPrio() {
    const base = filtered("pl").filter(r => !r.p.selesai), done = filtered("pl").filter(r => r.p.selesai).length;
    $("#anPrio").innerHTML = `<div class="an-prio-grid">${[1, 2, 3, 4].map(l => {
      const L = LV[l] || {}, xs = base.filter(r => r.p.lvl === l), kat = new Map(); xs.forEach(r => kat.set(r.p.kat, (kat.get(r.p.kat) || 0) + 1));
      return `<button type="button" class="an-pcol${S.pl === l ? " on" : ""}" data-pl="${l}" style="--c:${L.c}" aria-pressed="${S.pl === l}">
        <span class="an-pcol-h"><b>${L.k}</b>${esc(L.l)}</span><span class="an-pcol-n">${xs.length}<small>laporan</small></span>
        <span class="an-pcol-d">${esc(L.d || "")}</span>
        <span class="an-pcol-k">${[...kat.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `<i>${esc(k)} <em>${v}</em></i>`).join("") || `<i class="muted">—</i>`}</span>
        <span class="an-pcol-a">${svg('<path d="M5 12h14M13 6l6 6-6 6"/>')}${esc(L.act || "")}</span></button>`; }).join("")}</div>
      ${done ? `<p class="muted sm an-note">${done} laporan dengan issue close tidak dihitung dalam antrean prioritas.</p>` : ""}`;
  }

  /* ---------- Grafik ---------- */
  function renderCharts() {
    const base = filtered("upt");
    const upts = [...new Set(ROWS.map(r => r.upt))].map(u => ({ u, xs: base.filter(r => r.upt === u) })).filter(x => x.xs.length || x.u === S.upt).sort((a, b) => b.xs.length - a.xs.length);
    const mu = Math.max(1, ...upts.map(x => x.xs.length));
    $("#anUpt").innerHTML = `<ul class="an-stack">${upts.map(x => `<li class="te-click${S.upt === x.u ? " on" : ""}" data-upt="${esc(x.u)}" title="${esc(x.u)}"><span class="bl">${esc(x.u.replace(/^UPT /, ""))}</span>
        <span class="an-stack-bar" style="width:${x.xs.length / mu * 100}%">${ST.map(s => { const v = x.xs.filter(r => r.status === s.k).length; return v ? `<i style="flex:${v};background:${s.c}" title="${esc(s.k)}: ${v}"></i>` : ""; }).join("")}</span><b>${x.xs.length}</b></li>`).join("")}</ul>
      <div class="an-legend">${ST.map(s => `<span><i style="background:${s.c}"></i>${esc(s.k)}</span>`).join("")}</div>`;
    // tren 24 bulan terakhir (sampai bulan export)
    const end = new Date((DOC.per || ROWS.map(r => r.tgl).sort().pop()) + "T00:00:00"), months = [];
    for (let k = 23; k >= 0; k--) { const d = new Date(end.getFullYear(), end.getMonth() - k, 1); months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`); }
    const cur = filtered(), cnt = Object.fromEntries(months.map(m => [m, cur.filter(r => r.bln === m).length])), older = cur.filter(r => r.bln && r.bln < months[0]).length;
    const mt = Math.max(1, ...Object.values(cnt));
    $("#anTren").innerHTML = `<div class="an-cols">${months.map(m => { const v = cnt[m], [y, mo] = m.split("-"); return `<div class="an-col" title="${BULAN[+mo - 1]} ${y}: ${v} laporan"><b>${v || ""}</b><i style="height:${v / mt * 100}%"></i><span>${+mo === 1 || m === months[0] ? `${BULAN[+mo - 1]}<br>${y}` : BULAN[+mo - 1]}</span></div>`; }).join("")}</div>
      <p class="muted sm an-note">${older ? `${older} laporan bertanggal sebelum ${BULAN[+months[0].slice(5) - 1]} ${months[0].slice(0, 4)} tidak ditampilkan pada grafik ini.` : "Semua laporan tercakup pada grafik."} Puncak: ${(() => { const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]; return top && top[1] ? `${BULAN[+top[0].slice(5) - 1]} ${top[0].slice(0, 4)} (${top[1]} laporan)` : "—"; })()}.</p>`;
    // jenis alat
    const bj = filtered("jenis"), jm = new Map(); bj.forEach(r => jm.set(r.jenis, (jm.get(r.jenis) || 0) + 1));
    const J = [...jm.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10), mj = Math.max(1, ...J.map(x => x[1]));
    $("#anJenis").innerHTML = J.length ? `<ul class="bars ab-bars">${J.map(([k, v]) => `<li class="te-click${S.jenis === k ? " on" : ""}" data-jenis="${esc(k)}" title="${esc(k)}"><span class="bl">${esc(k)}</span><span class="bt"><i style="width:${v / mj * 100}%;background:var(--primary)"></i></span><b>${v}</b></li>`).join("")}</ul>
      <p class="muted sm an-note">${jm.size} jenis alat uji tercatat pada data yang ditampilkan.</p>` : `<p class="dnil">Tidak ada data.</p>`;
    // matriks kondisi sebelum -> sesudah
    const K = ["Normal", "50%", "Rusak", "Obsolete"], has = v => K.map(x => x.toUpperCase()).includes(String(v || "").toUpperCase());
    const keyOf = v => has(v) ? K.find(x => x.toUpperCase() === String(v).toUpperCase()) : "Lainnya";
    const ks = K.concat(cur.some(r => !has(r.sebelum) || !has(r.sesudah)) ? ["Lainnya"] : []);
    const mx = {}; cur.forEach(r => { const a = keyOf(r.sebelum), b = keyOf(r.sesudah); mx[a + "|" + b] = (mx[a + "|" + b] || 0) + 1; });
    const mm = Math.max(1, ...Object.values(mx));
    $("#anKond").innerHTML = `<div class="an-mx" style="--n:${ks.length}"><span class="an-mx-c an-mx-h">Sebelum ↓ / Sesudah →</span>${ks.map(k => `<span class="an-mx-c an-mx-h" style="color:${kondC(k)}">${esc(k)}</span>`).join("")}
      ${ks.map(a => `<span class="an-mx-c an-mx-h" style="color:${kondC(a)}">${esc(a)}</span>${ks.map(b => { const v = mx[a + "|" + b] || 0; return `<span class="an-mx-c an-mx-v${v ? "" : " zero"}" style="--a:${v / mm};--c:${kondC(b)}" title="${esc(a)} → ${esc(b)}: ${v} laporan">${v || "·"}</span>`; }).join("")}`).join("")}</div>
      <p class="muted sm an-note">${(mx["Normal|Rusak"] || 0)} laporan: alat semula <b>Normal</b> menjadi <b>Rusak</b>. Nilai 50% sesuai tampilan di file export.</p>`;
    // anomali berulang
    $("#anUlang").innerHTML = ULANG.length ? `<ul class="an-ulang">${ULANG.slice(0, 8).map(x => `<li data-alat="${esc(x.id)}" class="te-click${S.alat === x.id ? " on" : ""}" tabindex="0"><span class="an-ulang-n">${x.n}×</span><span><b>${esc(x.r[0].jenis)}</b><small>${esc(x.id)} · ${esc(x.r[0].merk || "—")} ${esc(x.r[0].tipe || "")} · ${esc(x.r[0].upt.replace(/^UPT /, ""))}${x.r[0].gi ? " · " + esc(x.r[0].gi) : ""}</small></span><em>terakhir ${esc(tgl(x.r[0].tgl))}</em></li>`).join("")}</ul>${ULANG.length > 8 ? `<p class="muted sm an-note">+${ULANG.length - 8} alat lain berulang — cari ID alatnya di tabel.</p>` : ""}` : `<p class="dnil">Tidak ada alat dengan anomali berulang.</p>`;
    // merk
    const mk = new Map(); cur.forEach(r => { const m = (r.merk || "Tanpa merk").toUpperCase(); mk.set(m, (mk.get(m) || 0) + 1); });
    const M = [...mk.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8), mmk = Math.max(1, ...M.map(x => x[1]));
    $("#anMerk").innerHTML = `<ul class="bars ab-bars">${M.map(([k, v]) => `<li title="${esc(k)}"><span class="bl">${esc(k)}</span><span class="bt"><i style="width:${v / mmk * 100}%;background:var(--p3)"></i></span><b>${v}</b></li>`).join("")}</ul>`;
  }

  /* ---------- Filter UI & tabel ---------- */
  const opt = (v, l, cur) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(l)}</option>`;
  function renderFilters() {
    const b = filtered("st");
    $("#anSt").innerHTML = [["", "Semua status", b.length], ...ST.map(s => [s.k, s.k, b.filter(r => r.status === s.k).length])].map(([v, l, c]) =>
      `<button type="button" class="ab-chip${S.st === v ? " on" : ""}" data-st="${esc(v)}" aria-pressed="${S.st === v}"><span>${esc(l)}</span><em>${c}</em></button>`).join("")
      + (S.issue || S.prio || S.pl || S.jenis || S.alat ? `<button type="button" class="ab-chip an-clear" data-clear="1"><span>${[S.issue && "Issue " + (S.issue === "CLOSE" ? "close" : "open"), S.prio && "Prioritas " + S.prio, S.pl && `${(LV[S.pl] || {}).k} ${(LV[S.pl] || {}).l}`, S.jenis, S.alat && "Alat " + S.alat].filter(Boolean).map(esc).join(" · ")}</span><em>✕</em></button>` : "");
    const upts = [...new Set(ROWS.map(r => r.upt))].sort(), ultgs = [...new Set(ROWS.filter(r => !S.upt || r.upt === S.upt).map(r => r.ultg).filter(Boolean))].sort(), thns = [...new Set(ROWS.map(r => r.thn).filter(Boolean))].sort().reverse();
    if (S.ultg && !ultgs.includes(S.ultg)) S.ultg = "";
    $("#anUptSel").innerHTML = opt("", "Semua UPT", S.upt) + upts.map(u => opt(u, u, S.upt)).join("");
    $("#anUltgSel").innerHTML = opt("", "Semua ULTG", S.ultg) + ultgs.map(u => opt(u, u, S.ultg)).join("");
    $("#anThnSel").innerHTML = opt("", "Semua tahun", S.thn) + thns.map(u => opt(u, u, S.thn)).join("");
  }
  const COLS = [["pl", "Prioritas"], ["tgl", "Tgl. anomali"], ["jenis", "Alat uji"], ["upt", "Lokasi"], ["anomali", "Anomali / kerusakan"], ["sesudah", "Kondisi"], ["status", "Status / issue"]];
  function renderTable() {
    const { k, dir } = S.sort;
    const val = r => k === "pl" ? r.p.lvl * 10 + (r.p.selesai ? 5 : 0) : r[k];
    const L = filtered().sort((a, b) => (k === "pl" ? (val(a) - val(b)) : String(val(a) || "").localeCompare(String(val(b) || ""), "id", { numeric: true })) * dir || b.tgl.localeCompare(a.tgl));
    const per = S.all ? Math.max(1, L.length) : PER;
    const pages = Math.max(1, Math.ceil(L.length / per)); S.page = Math.min(S.page, pages);
    const P = L.slice((S.page - 1) * per, S.page * per);
    const allSel = P.length && P.every(r => SEL.has(r.key));
    $("#anHead").innerHTML = `<tr><th class="an-chk"><input type="checkbox" id="anSelAll" aria-label="Pilih semua baris yang tampil"${allSel ? " checked" : ""}></th>${COLS.map(([key, l]) => `<th class="sortable${k === key ? " on" : ""}" data-sort="${key}">${l}${k === key ? (dir < 0 ? " ▾" : " ▴") : ""}</th>`).join("")}</tr>`;
    $("#anRows").innerHTML = P.map(r => `<tr data-i="${r.i}" tabindex="0" class="${r.p.selesai ? "an-done " : ""}${SEL.has(r.key) ? "an-sel" : ""}">
      <td class="an-chk"><input type="checkbox" data-sel="${esc(r.key)}" aria-label="Pilih ${esc(r.jenis)} ${esc(r.id || "")}"${SEL.has(r.key) ? " checked" : ""}></td>
      <td>${prioBadge(r)}<div class="muted sm an-pkat">${r.p.selesai ? "Selesai (issue close)" : esc(r.p.kat)}</div>${usBadge(r)}</td>
      <td class="an-tgl">${esc(tgl(r.tgl))}</td>
      <td><b>${esc(r.jenis)}</b>${r.pakai ? `<span class="muted sm"> · ${esc(r.pakai)}</span>` : ""}<div class="muted sm">${esc(r.id || "—")} · ${esc([r.merk, r.tipe].filter(Boolean).join(" ") || "—")}${byId.get(r.id) && byId.get(r.id).length > 1 ? ` <span class="badge warn">${byId.get(r.id).length}× anomali</span>` : ""}</div></td>
      <td><b class="sm">${esc(r.upt)}</b><div class="muted sm">${esc(r.ultg || "—")}${r.gi ? " · " + esc(r.gi) : ""}</div></td>
      <td><div class="an-txt">${esc(r.anomali || "—")}</div></td>
      <td>${kondPair(r)}</td>
      <td><div class="an-stcell">${stBadge(r.status)}${issueBadge(r.issue)}</div>${r.prioritas ? `<div class="muted sm">Prioritas ${esc(r.prioritas)}</div>` : ""}</td></tr>`).join("");
    $("#anEmpty").hidden = L.length > 0;
    $("#anShown").innerHTML = `Menampilkan <b>${L.length}</b> dari ${ROWS.length} laporan anomali`;
    $("#anCount").textContent = L.length ? (S.all ? `Menampilkan semua ${L.length} baris` : `Baris ${(S.page - 1) * per + 1}–${(S.page - 1) * per + P.length} dari ${L.length}`) : "";
    const allBtn = L.length > PER ? `<button type="button" class="btn ${S.all ? "ghost" : "primary"} sm" data-all="1">${S.all ? `Tampilkan ${PER} per halaman` : `Tampilkan semua data (${L.length})`}</button>` : "";
    $("#anPager").innerHTML = allBtn + (pages > 1 ? `<button type="button" class="btn ghost sm" data-page="${S.page - 1}" ${S.page <= 1 ? "disabled" : ""}>‹</button><span class="muted sm">Hal. <b>${S.page}</b>/${pages}</span><button type="button" class="btn ghost sm" data-page="${S.page + 1}" ${S.page >= pages ? "disabled" : ""}>›</button>` : "");
  }
  function render() { renderKpi(); renderPrio(); renderCharts(); renderFilters(); renderTable(); renderBulk(); renderUsulan(); }

  /* ---------- Pemilihan & daftar usulan ---------- */
  function renderBulk() {
    const n = SEL.size, sel = ROWS.filter(r => SEL.has(r.key)), sp = sel.filter(r => r.saran === "pengadaan").length;
    $("#anBulk").hidden = !n;
    if (!n) return;
    $("#anBulk").innerHTML = `<span class="an-bulk-n"><b>${n}</b> laporan dipilih</span>
      <button type="button" class="btn sm an-b-fix" data-bulk="perbaikan">${svg('<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4 2.5-2.5Z"/>')}Usulkan perbaikan</button>
      <button type="button" class="btn sm an-b-buy" data-bulk="pengadaan">${svg('<path d="M3 4h2l2.4 11.2a1 1 0 0 0 1 .8h9.2a1 1 0 0 0 1-.8L20 8H6"/><circle cx="9" cy="20" r="1.5"/><circle cx="17" cy="20" r="1.5"/>')}Usulkan pengadaan</button>
      <button type="button" class="btn ghost sm" data-bulk="saran" title="Perbaikan / pengadaan otomatis menurut isi kesimpulan & catatan">Sesuai saran (${n - sp} perbaikan · ${sp} pengadaan)</button>
      <button type="button" class="btn ghost sm" data-bulk="hapus">Hapus dari usulan</button>
      <button type="button" class="btn ghost sm" data-bulk="batal">Batal pilih</button>`;
  }
  const usRows = () => ROWS.filter(r => US[r.key]).sort((a, b) => a.p.lvl - b.p.lvl || a.upt.localeCompare(b.upt) || b.tgl.localeCompare(a.tgl));
  function renderSync() {
    const el = $("#anUsSync"); if (!el) return;
    const hm = d => { const x = new Date(d); return isNaN(x) ? "" : x.toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); };
    el.innerHTML = SY.loading ? `<span class="chip sync loading"><i class="live-dot"></i>Memuat usulan dari Google Sheets…</span>`
      : SY.busy ? `<span class="chip sync loading"><i class="live-dot"></i>Menyimpan ke Google Sheets…</span>`
      : SY.live ? `<span class="chip sync live"><i class="live-dot"></i>Tersimpan di Google Sheets</span><span class="muted sm">sheet USULAN ANOMALI ALAT UJI (NEW) · dapat dilihat semua pengguna${SY.updated ? ` · perubahan terakhir ${hm(SY.updated)}` : ""}</span>`
      : `<span class="chip sync error"><i class="live-dot"></i>Disimpan di browser ini</span><span class="muted sm">${API ? esc(SY.err || "Google Sheets belum terhubung") + " — tempel Code.gs terbaru lalu Deploy New version agar usulan tersimpan bersama." : "Apps Script belum diatur di config.js."}</span>`;
    const migN = SY.live ? Object.keys(LOCAL).filter(k => !US[k] && ROWS.some(r => r.key === k)).length : 0;
    $("#anUsMig").hidden = !migN;
    if (migN) $("#anUsMigTxt").innerHTML = `Ada <b>${migN}</b> usulan yang sebelumnya tersimpan hanya di browser ini.`;
    $("#anUsReload").hidden = !API;
  }
  function renderUsulan() {
    renderSync();
    const L = usRows(), nP = L.filter(r => US[r.key].jenis === "perbaikan").length, nB = L.length - nP;
    $("#anUsXlsx").disabled = $("#anUsCopy").disabled = $("#anUsClear").disabled = !L.length;
    if (!L.length) {
      $("#anUsBody").innerHTML = `<div class="an-us-empty">${svg('<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>')}<div><b>Belum ada alat yang diusulkan.</b><p>Centang laporan pada tabel di atas lalu pilih <b>Usulkan perbaikan</b> atau <b>Usulkan pengadaan</b>, atau buka detail laporan dan pilih jenis usulannya. ${SY.live ? "Usulan tersimpan di Google Sheets dan terlihat oleh semua pengguna; menyimpan memerlukan kode akses edit." : "Pilihan tersimpan di browser komputer ini; gunakan <b>Unduh Excel</b> untuk membagikan atau memindahkannya."}</p></div></div>`;
      return;
    }
    const byUpt = new Map(); L.forEach(r => { const x = byUpt.get(r.upt) || { p: 0, b: 0 }; US[r.key].jenis === "perbaikan" ? x.p++ : x.b++; byUpt.set(r.upt, x); });
    const pl = l => L.filter(r => r.p.lvl === l).length;
    $("#anUsBody").innerHTML = `<div class="an-us-sum">
        <div style="--c:${JU.perbaikan.c}"><b>${nP}</b><span>Usulan perbaikan</span></div>
        <div style="--c:${JU.pengadaan.c}"><b>${nB}</b><span>Usulan pengadaan</span></div>
        <div><b>${new Set(L.map(r => r.id).filter(Boolean)).size}</b><span>Alat (ID unik)</span></div>
        <div class="an-us-pl">${[1, 2, 3, 4].map(l => `<span style="--c:${(LV[l] || {}).c}">${(LV[l] || {}).k} <b>${pl(l)}</b></span>`).join("")}</div>
      </div>
      <div class="an-us-upt">${[...byUpt.entries()].sort((a, b) => (b[1].p + b[1].b) - (a[1].p + a[1].b)).map(([u, x]) => `<span><b>${esc(u.replace(/^UPT /, ""))}</b> ${x.p ? `<i style="--c:${JU.perbaikan.c}">${x.p} perbaikan</i>` : ""}${x.b ? `<i style="--c:${JU.pengadaan.c}">${x.b} pengadaan</i>` : ""}</span>`).join("")}</div>
      <div class="table-wrap an-us-table"><table class="table"><thead><tr><th>No</th><th>Prioritas</th><th>Alat uji</th><th>Lokasi</th><th>Anomali / kesimpulan</th><th>Jenis usulan</th><th>Catatan usulan</th><th></th></tr></thead><tbody>
      ${L.map((r, n) => { const u = US[r.key]; return `<tr data-uk="${esc(r.key)}">
        <td class="num">${n + 1}</td><td>${prioBadge(r)}</td>
        <td><b>${esc(r.jenis)}</b><div class="muted sm">${esc(r.id || "—")} · ${esc([r.merk, r.tipe].filter(Boolean).join(" ") || "—")}${r.sn ? " · SN " + esc(r.sn) : ""}</div></td>
        <td class="sm"><b>${esc(r.upt)}</b><div class="muted">${esc(r.ultg || "—")}${r.gi ? " · " + esc(r.gi) : ""}</div></td>
        <td class="sm"><div class="an-txt">${esc(r.anomali || "—")}</div>${r.kesimpulan ? `<div class="muted an-txt">Kesimpulan: ${esc(r.kesimpulan)}</div>` : ""}</td>
        <td><select data-ujenis aria-label="Jenis usulan">${Object.entries(JU).map(([k, v]) => `<option value="${k}"${u.jenis === k ? " selected" : ""}>${v.s}</option>`).join("")}</select>${u.jenis !== r.saran ? `<div class="muted sm">saran: ${JU[r.saran].s}</div>` : ""}</td>
        <td><input type="text" data-ucat value="${esc(u.catatan || "")}" placeholder="mis. kirim ke pabrikan, anggaran 2027" maxlength="300"></td>
        <td><button type="button" class="icon-btn sm" data-udel title="Hapus dari usulan" aria-label="Hapus dari usulan">${svg('<path d="M6 6l12 12M18 6 6 18"/>')}</button></td></tr>`; }).join("")}
      </tbody></table></div>
      <p class="muted sm an-note">${SY.live ? `${L.length} usulan tersimpan di Google Sheets (sheet USULAN ANOMALI ALAT UJI (NEW)), terlihat oleh semua pengguna.` : `Tersimpan di browser komputer ini (${L.length} usulan).`} Unduh Excel untuk dijadikan pedoman penyesuaian di SIMANJI.</p>`;
  }
  const EXPORT_COLS = [["No", (r, n) => n + 1], ["Jenis Usulan", r => JU[US[r.key].jenis].s], ["Prioritas", r => `${r.p.k} ${r.p.l}`], ["Kategori Kerusakan", r => r.p.kat],
    ["ID Alat", r => r.id], ["Nama Alat", r => r.nama], ["Merk", r => r.merk], ["Type", r => r.tipe], ["Serial Number", r => r.sn], ["UPT", r => r.upt], ["ULTG", r => r.ultg], ["Gardu Induk", r => r.gi],
    ["Tgl. Anomali", r => r.tgl], ["Anomali / Kerusakan", r => r.anomali], ["Kesimpulan", r => r.kesimpulan], ["Kondisi Sebelum", r => r.sebelum], ["Kondisi Sesudah", r => r.sesudah],
    ["Status Verifikasi", r => r.status], ["Kode Evaluasi", r => r.kode], ["Issue", r => r.issue], ["Catatan Usulan", r => US[r.key].catatan || ""], ["Tanggal Diusulkan", r => US[r.key].at || ""], ["Kunci Data", r => r.key]];
  const loadXLSX = () => window.XLSX ? Promise.resolve(window.XLSX) : new Promise((res, rej) => { const sc = document.createElement("script"); sc.src = "vendor/xlsx/xlsx.mini.min.js"; sc.onload = () => res(window.XLSX); sc.onerror = () => rej(new Error("Pustaka Excel gagal dimuat")); document.head.appendChild(sc); });
  async function exportXlsx() {
    const L = usRows(); if (!L.length) return;
    try {
      const X = await loadXLSX();
      const data = L.map((r, n) => Object.fromEntries(EXPORT_COLS.map(([h, f]) => [h, f(r, n) ?? ""])));
      const ws = X.utils.json_to_sheet(data, { header: EXPORT_COLS.map(c => c[0]) });
      ws["!cols"] = EXPORT_COLS.map(([h]) => ({ wch: /Anomali|Kesimpulan|Catatan/.test(h) ? 45 : /Nama Alat|Kategori/.test(h) ? 30 : /Kunci/.test(h) ? 28 : 14 }));
      ws["!autofilter"] = { ref: ws["!ref"] };
      const nP = L.filter(r => US[r.key].jenis === "perbaikan").length;
      const sum = [["Usulan Tindak Lanjut Anomali Alat Uji"], ["Sumber data", `${DOC.sistem || "SIMANJI"} · ${DOC.source} (per ${DOC.per})`], ["Tanggal unduh", new Date().toISOString().slice(0, 10)], [],
        ["Usulan perbaikan", nP], ["Usulan pengadaan", L.length - nP], ["Total usulan", L.length], [], ["Per UPT", "Perbaikan", "Pengadaan"],
        ...[...new Set(L.map(r => r.upt))].sort().map(u => [u, L.filter(r => r.upt === u && US[r.key].jenis === "perbaikan").length, L.filter(r => r.upt === u && US[r.key].jenis === "pengadaan").length]),
        [], ["Per prioritas", "Jumlah"], ...[1, 2, 3, 4].map(l => [`${(LV[l] || {}).k} ${(LV[l] || {}).l}`, L.filter(r => r.p.lvl === l).length])];
      const ws2 = X.utils.aoa_to_sheet(sum); ws2["!cols"] = [{ wch: 28 }, { wch: 40 }, { wch: 12 }];
      const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, "Usulan"); X.utils.book_append_sheet(wb, ws2, "Ringkasan");
      X.writeFile(wb, `Usulan_Tindak_Lanjut_Anomali_Alat_Uji_${new Date().toISOString().slice(0, 10)}.xlsx`);
      toast(`${L.length} usulan diunduh ke Excel`);
    } catch (e) { toast(String(e.message || e)); }
  }
  async function importXlsx(file) {
    try {
      const X = await loadXLSX(), wb = X.read(await file.arrayBuffer(), { type: "array" });
      const rows = X.utils.sheet_to_json(wb.Sheets["Usulan"] || wb.Sheets[wb.SheetNames[0]], { defval: "" });
      let miss = 0; const items = [];
      rows.forEach(x => {
        const r = ROWS.find(y => y.key === String(x["Kunci Data"] || "").trim()); if (!r) { miss++; return; }
        items.push({ key: r.key, jenis: /pengadaan/i.test(x["Jenis Usulan"]) ? "pengadaan" : "perbaikan", catatan: String(x["Catatan Usulan"] || ""), at: String(x["Tanggal Diusulkan"] || "") });
      });
      if (await commitUsulan(items)) { render(); toast(`${items.length} usulan dimuat dari Excel${SY.live ? " ke Google Sheets" : ""}${miss ? ` · ${miss} baris tidak cocok dengan data saat ini` : ""}`); }
    } catch (e) { toast("File tidak dapat dibaca: " + String(e.message || e)); }
  }
  const reset = () => { S.page = 1; render(); };

  /* ---------- Detail ---------- */
  function openDetail(i) {
    const r = ROWS[i]; if (!r) return;
    $("#anDlgTitle").textContent = r.nama || r.jenis;
    $("#anDlgSub").innerHTML = `${esc(r.id || "—")} · ${esc(r.upt)}${r.ultg ? " · " + esc(r.ultg) : ""} ${stBadge(r.status)} ${issueBadge(r.issue)}`;
    const dd = (l, v, cls) => `<div${cls ? ` class="${cls}"` : ""}><dt>${l}</dt><dd class="${v ? "pre" : "nil"}">${v || "—"}</dd></div>`;
    const hist = (byId.get(r.id) || []).filter(x => x !== r).sort((a, b) => b.tgl.localeCompare(a.tgl));
    $("#anDlgBody").innerHTML = `
      <section class="dsec"><h4>Identitas peralatan</h4><dl class="dgrid">${dd("ID alat", esc(r.id))}${dd("Nama alat", esc(r.nama))}${dd("Merk", esc(r.merk))}${dd("Type", esc(r.tipe))}${dd("Serial number", esc(r.sn))}${dd("UPT", esc(r.upt))}${dd("ULTG", esc(r.ultg))}${dd("Gardu induk", esc(r.gi))}</dl></section>
      <section class="dsec"><h4>Data anomali <small>${esc(tgl(r.tgl))}</small></h4><dl class="dgrid">${dd("Anomali / kerusakan", esc(r.anomali), "wide")}${dd("Kronologi", esc(r.kronologi), "wide")}${dd("Mitigasi", esc(r.mitigasi), "wide")}${dd("Kesimpulan", esc(r.kesimpulan), "wide")}</dl></section>
      <section class="dsec an-dprio" style="--c:${r.p.c}"><h4>Prioritas penanganan</h4>
        <div class="an-dprio-top">${prioBadge(r)}<span><b>${esc(r.p.kat)}</b>${r.p.selesai ? ` · <span class="badge ok">Selesai (issue close)</span>` : ""}<small>${esc(r.p.d || "")}</small></span></div>
        <ul class="an-dprio-why"><li>${esc(r.p.alasan)}${r.p.base !== r.p.lvl ? ` → awalnya ${esc((LV[r.p.base] || {}).k || "")}` : ""}</li>${r.p.notes.map(n => `<li>${esc(n)}</li>`).join("")}</ul>
        <p class="an-dprio-act"><b>Saran tindak lanjut:</b> ${esc(r.p.act || "")}</p></section>
      <section class="dsec an-dus"><h4>Usulan tindak lanjut <small>pedoman SIMANJI</small></h4>
        <div class="an-dus-opts" role="radiogroup" aria-label="Jenis usulan">${[["perbaikan", JU.perbaikan.l], ["pengadaan", JU.pengadaan.l], ["", "Tidak diusulkan"]].map(([v, l]) => `<label class="an-dus-opt${(usOf(r) ? usOf(r).jenis : "") === v ? " on" : ""}" style="--c:${v ? JU[v].c : "var(--text-3)"}"><input type="radio" name="anDus" value="${v}"${(usOf(r) ? usOf(r).jenis : "") === v ? " checked" : ""}>${l}${v && r.saran === v ? ` <em>saran</em>` : ""}</label>`).join("")}</div>
        <input type="text" class="an-dus-cat" id="anDusCat" data-k="${esc(r.key)}" value="${esc(usOf(r) ? usOf(r).catatan : "")}" placeholder="Catatan usulan (opsional), mis. kirim ke pabrikan / masuk anggaran 2027" maxlength="300"${usOf(r) ? "" : " disabled"}>
        <p class="muted sm">Saran otomatis: <b>${JU[r.saran].s}</b> — berdasarkan isi kesimpulan, mitigasi, dan catatan. Pilihan langsung tersimpan.</p></section>
      <section class="dsec"><h4>Kondisi alat</h4><div class="an-kond-big">${kondPair(r)}</div></section>
      <section class="dsec"><h4>Status & evaluasi FASHAR</h4><dl class="dgrid">${dd("Status verifikasi", stBadge(r.status))}${dd("Kode evaluasi", esc(r.kode))}${dd("Issue", issueBadge(r.issue))}${dd("Prioritas", esc(r.prioritas))}${dd("Tindak lanjut", esc(r.tindak))}${dd("Catatan", esc(r.catatan), "wide")}</dl></section>
      ${hist.length ? `<section class="dsec"><h4>Riwayat anomali alat ini <small>${hist.length + 1} laporan</small></h4><ul class="an-hist">${hist.map(h => `<li data-open="${h.i}" tabindex="0"><span>${esc(tgl(h.tgl))}</span><b>${esc(h.anomali || "—")}</b>${stBadge(h.status)}</li>`).join("")}</ul></section>` : ""}
      <p class="muted sm">Sumber: ${esc(DOC.sistem || "SIMANJI")} · ${esc(DOC.source)}</p>`;
    $("#anDialog").dataset.k = r.key;
    $("#anDialog").showModal();
  }

  /* ---------- Panduan penentuan prioritas ---------- */
  document.body.insertAdjacentHTML("beforeend", `<dialog class="modal modal-lg an-guide" id="anGuide" aria-labelledby="anGuideTitle"><div class="modal-wrap">
   <header class="modal-head"><div><h3 id="anGuideTitle">Panduan penentuan prioritas alat uji</h3><p>Cara dashboard menentukan prioritas penanganan setiap laporan anomali</p></div><button class="icon-btn" type="button" onclick="this.closest('dialog').close()" aria-label="Tutup">${svg('<path d="M6 6l12 12M18 6 6 18"/>')}</button></header>
   <div class="modal-body" id="anGuideBody"></div>
   <footer class="modal-foot"><div class="modal-btns"><button class="btn ghost" type="button" id="anGuidePrint">${svg('<path d="M6 9V3h12v6M6 18H4v-7h16v7h-2M8 14h8v7H8z"/>')}Cetak panduan</button><button class="btn primary" type="button" onclick="this.closest('dialog').close()">Tutup</button></div></footer></div></dialog>`);
  const SRC_TXT = { a: "Anomali / kerusakan", ak: "Anomali + kesimpulan", all: "Anomali + kesimpulan + kronologi" };
  function guideHTML() {
    const R = window.ANOMALI_PRIO_RULES || [], open = ROWS.filter(r => !r.p.selesai);
    const lv = l => LV[l] || {}, badge = l => `<span class="an-prio" style="--c:${lv(l).c}"><b>${lv(l).k}</b>${esc(lv(l).l)}</span>`;
    const cnt = kat => open.filter(r => r.p.kat === kat).length;
    const contoh = l => { const seen = new Set(); return open.filter(r => r.p.lvl === l && r.p.base === l && r.anomali && !seen.has(r.anomali.toLowerCase()) && seen.add(r.anomali.toLowerCase())).slice(0, 3); };
    const pick = (f) => ROWS.find(f);
    const ex = [pick(r => r.p.kat === "Bahaya keselamatan"), pick(r => r.p.kat === "Mati total / tidak menyala" && r.p.base === r.p.lvl), pick(r => r.p.kat === "Tidak lolos kalibrasi"),
      pick(r => r.p.kat === "Catu daya / baterai" && r.p.base === r.p.lvl), pick(r => /Normal/.test(r.p.notes.join(" "))), pick(r => /FASHAR/.test(r.p.notes.join(" ")))].filter(Boolean);
    const toc = [["anG1", "Tujuan"], ["anG2", "Empat tingkat"], ["anG3", "Alur penentuan"], ["anG4", "Kata kunci"], ["anG5", "Penyesuaian"], ["anG6", "Contoh"], ["anG7", "Tips laporan"]];
    return `<nav class="an-g-toc">${toc.map(([id, t], i) => `<a href="#anomali" data-gto="${id}"><b>${i + 1}</b>${t}</a>`).join("")}</nav>

    <section class="an-g-sec" id="anG1"><h4>1. Tujuan</h4>
     <p>Setiap laporan anomali dari SIMANJI diberi <b>prioritas penanganan P1–P4</b> agar alat uji yang paling mengganggu pekerjaan pemeliharaan ditangani lebih dulu. Prioritas dihitung otomatis dari <b>isi teks laporan</b> (kolom Anomali / Kerusakan, Kesimpulan, dan Kronologi), kondisi alat sesudah anomali, serta hasil Evaluasi FASHAR bila sudah ada.</p>
     <div class="an-g-note">${svg('<circle cx="12" cy="12" r="9"/><path d="M12 8h.01M11 12h1v5h1"/>')}<span>Prioritas ini adalah <b>alat bantu penyaringan</b>. Keputusan akhir tetap pada verifikasi dan Evaluasi FASHAR.</span></div></section>

    <section class="an-g-sec" id="anG2"><h4>2. Empat tingkat prioritas</h4>
     <div class="an-g-levels">${[1, 2, 3, 4].map(l => `<div class="an-g-lv" style="--c:${lv(l).c}">
       <div class="an-g-lv-h">${badge(l)}<span class="an-g-lv-n">${open.filter(r => r.p.lvl === l).length}<small>laporan open</small></span></div>
       <p class="an-g-lv-d">${esc(lv(l).d || "")}</p>
       <div class="an-g-lbl">Ciri-ciri kerusakan</div><ul>${[...new Set(R.filter(x => x.lvl === l).map(x => x.kat))].map(k => `<li>${esc(k)}</li>`).join("")}</ul>
       <div class="an-g-lbl">Contoh dari data</div><ul class="an-g-ex">${contoh(l).map(r => `<li>“${esc(r.anomali.length > 90 ? r.anomali.slice(0, 90) + "…" : r.anomali)}”</li>`).join("") || "<li>—</li>"}</ul>
       <div class="an-g-act"><b>Tindak lanjut:</b> ${esc(lv(l).act || "")}</div></div>`).join("")}</div></section>

    <section class="an-g-sec" id="anG3"><h4>3. Alur penentuan</h4>
     <p>Pertanyaan dijawab berurutan dari atas. Jawaban <b>“Ya”</b> pertama menentukan tingkat awal, lalu tingkat disesuaikan (langkah 5).</p>
     <ol class="an-g-flow">
      <li style="--c:${lv(1).c}"><span class="q">Ada tanda <b>bahaya keselamatan</b>? (asap, terbakar, overheat, korslet, kebocoran gas — juga dicari di kronologi)</span><span class="a">Ya → ${badge(1)}</span></li>
      <li style="--c:${lv(1).c}"><span class="q">Alat <b>tidak dapat dipakai sama sekali</b>? (mati total / tidak menyala, tidak bisa inject atau mengukur, tidak dapat dioperasikan, pecah / patah, power supply rusak)</span><span class="a">Ya → ${badge(1)}</span></li>
      <li style="--c:${lv(2).c}"><span class="q">Alat menyala tetapi <b>hasil uji tidak dapat dipercaya</b>? (tidak akurat / acak / hunting, tidak lolos kalibrasi, sensor atau filter expired, error saat pengujian, hidup-mati tidak stabil)</span><span class="a">Ya → ${badge(2)}</span></li>
      <li style="--c:${lv(3).c}"><span class="q">Hanya <b>fungsi pendukung</b> yang terganggu? (baterai / charging, layar, penyimpanan / software, kabel / probe / konektor, kinerja menurun)</span><span class="a">Ya → ${badge(3)}</span></li>
      <li style="--c:${lv(4).c}"><span class="q">Hanya <b>kerusakan minor</b> atau <b>administratif</b>? (engsel oblak, casing, kelengkapan pengadaan)</span><span class="a">Ya → ${badge(4)}</span></li>
      <li style="--c:${lv(2).c}"><span class="q">Laporan hanya menulis <b>“rusak”</b> tanpa rincian?</span><span class="a">→ ${badge(2)} agar segera diverifikasi</span></li>
     </ol>
     <p class="muted sm">Urutan pengecekan yang dipakai sistem persis mengikuti tabel kata kunci di bawah (nomor urut). Beberapa pola khusus dicek lebih dulu, misalnya “kadang nyala kadang mati” (P2) sebelum “mati” (P1), agar tidak salah tingkat.</p></section>

    <section class="an-g-sec" id="anG4"><h4>4. Daftar kata kunci</h4>
     <div class="table-wrap an-g-table"><table class="table"><thead><tr><th>No</th><th>Tingkat</th><th>Kategori</th><th>Kata kunci (contoh)</th><th>Dicari pada</th><th class="num">Laporan</th></tr></thead><tbody>
      ${R.map(x => `<tr><td class="num">${x.no}</td><td>${badge(x.lvl)}</td><td><b>${esc(x.kat)}</b></td><td class="sm">${esc(x.kw || "")}</td><td class="sm">${esc(SRC_TXT[x.src] || x.src)}</td><td class="num">${cnt(x.kat)}</td></tr>`).join("")}
     </tbody></table></div>
     <p class="muted sm">Pencocokan tidak membedakan huruf besar/kecil. Kolom “Laporan” menghitung laporan open per kategori (kategori yang muncul dua kali dihitung gabungan).</p></section>

    <section class="an-g-sec" id="anG5"><h4>5. Penyesuaian tingkat</h4>
     <div class="an-g-adj">
      <div><b>Kondisi sesudah “Normal”</b><p>Alat masih dapat dipakai → prioritas <b>turun 1 tingkat</b> (mis. P2 → P3). Tidak berlaku untuk tanda bahaya keselamatan.</p></div>
      <div><b>Kondisi sesudah “50%”</b><p>Alat masih berfungsi sebagian → <b>P1 diturunkan menjadi P2</b>.</p></div>
      <div><b>Evaluasi FASHAR “Tinggi”</b><p>Penetapan FASHAR dihormati → prioritas <b>minimal P2</b>.</p></div>
      <div><b>Issue CLOSE</b><p>Anomali sudah selesai → ditandai <b>Selesai</b> dan tidak dihitung dalam antrean prioritas.</p></div>
     </div></section>

    <section class="an-g-sec" id="anG6"><h4>6. Contoh penerapan</h4>
     <div class="an-g-cases">${ex.map(r => `<div class="an-g-case" style="--c:${r.p.c}"><div class="an-g-case-h"><b>${esc(r.jenis)}</b><span class="muted sm">${esc(r.id || "")} · ${esc(tgl(r.tgl))}</span></div>
       <p class="an-g-quote">“${esc(r.anomali.length > 140 ? r.anomali.slice(0, 140) + "…" : r.anomali)}”</p>${/kronologi/.test(r.p.alasan) && r.kronologi ? `<p class="an-g-quote an-g-kron"><b>Kronologi:</b> “${esc(r.kronologi.length > 140 ? r.kronologi.slice(0, 140) + "…" : r.kronologi)}”</p>` : ""}
       <ol class="an-g-steps"><li>${esc(r.p.alasan)} → kategori <b>${esc(r.p.kat)}</b> (${esc((LV[r.p.base] || {}).k || "")})</li>${r.p.notes.map(n => `<li>${esc(n)}</li>`).join("")}<li>Kondisi: ${esc(kondTxt(r.sebelum))} → ${esc(kondTxt(r.sesudah))}</li></ol>
       <div class="an-g-case-r">Hasil: ${prioBadge(r)}</div></div>`).join("")}</div></section>

    <section class="an-g-sec" id="anG7"><h4>7. Tips menulis laporan anomali agar prioritas tepat</h4>
     <ul class="an-g-tips">
      <li><b>Tulis gejala yang spesifik</b>, bukan hanya “rusak”. Contoh: “alat tidak bisa menyala walau baterai baru”, “hasil tahanan isolasi berbeda 30% dengan alat pembanding”.</li>
      <li><b>Sebutkan apakah alat masih bisa dipakai</b> untuk pengujian, dan isi kolom kondisi <b>sesudah</b> dengan benar (Normal / Rusak).</li>
      <li><b>Laporkan tanda bahaya dengan jelas</b> (asap, bau hangus, panas berlebih, tersetrum) di kolom anomali atau kronologi.</li>
      <li>Untuk masalah akurasi, cantumkan <b>pembanding</b> atau hasil kalibrasi terakhir.</li>
      <li>Untuk komponen pendukung, sebutkan bagiannya: baterai, layar, kabel, probe, memory card, dan sebagainya.</li>
     </ul></section>`;
  }
  function openGuide() {
    $("#anGuideBody").innerHTML = guideHTML();
    $("#anGuide").showModal(); $("#anGuideBody").scrollTop = 0;
  }
  $("#anGuide").addEventListener("click", e => {
    if (e.target === $("#anGuide")) return $("#anGuide").close();
    const a = e.target.closest("[data-gto]"); if (a) { e.preventDefault(); const t = document.getElementById(a.dataset.gto); if (t) t.scrollIntoView({ behavior: "smooth", block: "start" }); }
  });
  $("#anGuidePrint").addEventListener("click", () => {
    const w = window.open("", "_blank"); if (!w) return toast("Izinkan pop-up untuk mencetak panduan");
    const css = [...document.querySelectorAll('link[rel="stylesheet"]')].map(l => `<link rel="stylesheet" href="${l.href}">`).join("");
    w.document.write(`<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Panduan penentuan prioritas alat uji</title>${css}<style>body{background:#fff;padding:24px;max-width:1000px;margin:auto}.an-g-toc{display:none}</style></head><body><h2>Panduan penentuan prioritas alat uji</h2><p class="muted">Dashboard PDKB &amp; FASHAR · data ${esc(DOC.sistem || "SIMANJI")} per ${esc(tgl(DOC.per))}</p>${guideHTML()}</body></html>`);
    w.document.close(); setTimeout(() => w.print(), 600);
  });

  /* ---------- Event ---------- */
  sec.addEventListener("click", e => {
    const t = e.target;
    const kp = t.closest("[data-kpi]"); if (kp) { const f = $("#anKpi").__f[+kp.dataset.kpi]; const on = isOn(f); S.st = ""; S.issue = ""; S.prio = ""; if (!on) Object.assign(S, f); return reset(); }
    const iss = t.closest("[data-issue]"); if (iss) { S.issue = S.issue === iss.dataset.issue ? "" : iss.dataset.issue; S.st = ""; return reset(); }
    const st = t.closest("[data-st]"); if (st) { const v = st.dataset.st; S.st = st.classList.contains("an-step") && S.st === v ? "" : v; if (st.classList.contains("an-step")) S.issue = ""; return reset(); }
    const up = t.closest("[data-upt]"); if (up) { S.upt = S.upt === up.dataset.upt ? "" : up.dataset.upt; S.ultg = ""; return reset(); }
    const jn = t.closest("[data-jenis]"); if (jn) { S.jenis = S.jenis === jn.dataset.jenis ? "" : jn.dataset.jenis; return reset(); }
    const al = t.closest("[data-alat]"); if (al) { S.alat = S.alat === al.dataset.alat ? "" : al.dataset.alat; reset(); return $("#anShown").scrollIntoView({ behavior: "smooth", block: "start" }); }
    if (t.closest("[data-clear]")) { S.issue = ""; S.prio = ""; S.pl = 0; S.jenis = ""; S.alat = ""; return reset(); }
    const pl = t.closest("[data-pl]"); if (pl) { S.pl = S.pl === +pl.dataset.pl ? 0 : +pl.dataset.pl; reset(); return; }
    if (t.closest("[data-all]")) { S.all = !S.all; S.page = 1; renderTable(); return $("#anShown").scrollIntoView({ behavior: "smooth", block: "start" }); }
    const so = t.closest("[data-sort]"); if (so) { const k = so.dataset.sort; S.sort = { k, dir: S.sort.k === k ? -S.sort.dir : (k === "tgl" ? -1 : 1) }; return renderTable(); }
    const pg = t.closest("[data-page]"); if (pg && !pg.disabled) { S.page = +pg.dataset.page; renderTable(); return $("#anShown").scrollIntoView({ behavior: "smooth", block: "start" }); }
    if (t.closest(".an-chk")) return; // klik kotak centang tidak membuka detail
    const bk = t.closest("[data-bulk]"); if (bk) {
      const a = bk.dataset.bulk, keys = [...SEL];
      if (a === "batal") { SEL.clear(); }
      else if (a === "hapus") { render(); setUsulan(keys, null).then(ok => { if (ok) { SEL.clear(); toast(`${keys.length} laporan dihapus dari usulan`); } render(); }); return; }
      else { render(); setUsulan(keys, a).then(ok => { if (ok) { SEL.clear(); toast(`${keys.length} laporan ditandai ${a === "saran" ? "sesuai saran" : JU[a].l.toLowerCase()}`); } render(); }); return; }
      return render();
    }
    if (t.closest("[data-udel]")) { const k = t.closest("[data-uk]").dataset.uk; setUsulan([k], null).then(() => render()); return render(); }
    const tr = t.closest("#anRows tr[data-i]"); if (tr) openDetail(+tr.dataset.i);
  });
  sec.addEventListener("keydown", e => { if (e.key !== "Enter") return; const x = e.target.closest("tr[data-i], [data-kpi], [data-alat]"); if (x) x.click(); });
  $("#anPrioInfo").addEventListener("click", openGuide);
  $("#anUptSel").addEventListener("change", e => { S.upt = e.target.value; S.ultg = ""; reset(); });
  $("#anUltgSel").addEventListener("change", e => { S.ultg = e.target.value; reset(); });
  $("#anThnSel").addEventListener("change", e => { S.thn = e.target.value; reset(); });
  $("#anUsSel").addEventListener("change", e => { S.us = e.target.value; reset(); });
  sec.addEventListener("change", e => {
    const t = e.target;
    if (t.matches("[data-sel]")) { t.checked ? SEL.add(t.dataset.sel) : SEL.delete(t.dataset.sel); t.closest("tr").classList.toggle("an-sel", t.checked); const all = $("#anSelAll"); if (all) all.checked = [...document.querySelectorAll("#anRows [data-sel]")].every(x => x.checked); return renderBulk(); }
    if (t.id === "anSelAll") { document.querySelectorAll("#anRows [data-sel]").forEach(x => { x.checked = t.checked; t.checked ? SEL.add(x.dataset.sel) : SEL.delete(x.dataset.sel); x.closest("tr").classList.toggle("an-sel", t.checked); }); return renderBulk(); }
    if (t.matches("[data-ujenis]")) { const k = t.closest("[data-uk]").dataset.uk; setUsulan([k], t.value).then(() => render()); return render(); }
    if (t.matches("[data-ucat]")) { const k = t.closest("[data-uk]").dataset.uk; if (US[k] && US[k].catatan !== t.value.trim()) commitUsulan([{ key: k, jenis: US[k].jenis, catatan: t.value.trim() }]).then(ok => { if (ok) toast("Catatan usulan tersimpan"); }); return; }
    if (t.id === "anUsImport" && t.files[0]) { importXlsx(t.files[0]); t.value = ""; }
  });
  $("#anUsXlsx").addEventListener("click", exportXlsx);
  $("#anUsCopy").addEventListener("click", async () => {
    const L = usRows(), H = EXPORT_COLS.filter(c => c[0] !== "Kunci Data");
    const tsv = [H.map(c => c[0]).join("\t"), ...L.map((r, n) => H.map(([, f]) => String(f(r, n) ?? "").replace(/[\t\n]+/g, " ")).join("\t"))].join("\n");
    try { await navigator.clipboard.writeText(tsv); toast(`${L.length} usulan disalin — tempel di Excel / spreadsheet`); } catch (e) { toast("Gagal menyalin; gunakan Unduh Excel"); }
  });
  $("#anUsClear").addEventListener("click", async () => { const ks = Object.keys(US); if (!ks.length || !confirm(`Hapus semua ${ks.length} usulan${SY.live ? " dari Google Sheets (berlaku untuk semua pengguna)" : " yang tersimpan di browser ini"}?`)) return; if (await setUsulan(ks, null)) { render(); toast("Semua usulan dihapus"); } });
  $("#anUsReload").addEventListener("click", () => loadUsulan(false));
  $("#anUsMigrate").addEventListener("click", async () => {
    const items = Object.entries(LOCAL).filter(([k]) => !US[k] && ROWS.some(r => r.key === k)).map(([k, v]) => ({ key: k, jenis: v.jenis, catatan: v.catatan, at: v.at }));
    if (!items.length) return;
    if (await commitUsulan(items)) { try { localStorage.removeItem(US_KEY); } catch (e) { } Object.keys(LOCAL).forEach(k => delete LOCAL[k]); render(); toast(`${items.length} usulan dari browser ini dikirim ke Google Sheets`); }
  });
  $("#anSearch").addEventListener("input", e => { S.q = e.target.value; S.page = 1; renderCharts(); renderFilters(); renderTable(); });
  $("#anDialog").addEventListener("change", e => {
    const t = e.target, k = $("#anDialog").dataset.k;
    if (t.name === "anDus") {
      setUsulan([k], t.value || null, t.value ? $("#anDusCat").value.trim() : null).then(ok => { if (!ok) { const u = US[k]; document.querySelectorAll("#anDlgBody [name=anDus]").forEach(x => { x.checked = x.value === (u ? u.jenis : ""); x.closest(".an-dus-opt").classList.toggle("on", x.checked); }); $("#anDusCat").disabled = !u; } renderTable(); renderUsulan(); });
      $("#anDusCat").disabled = !t.value;
      document.querySelectorAll("#anDlgBody .an-dus-opt").forEach(o => o.classList.toggle("on", o.querySelector("input").checked));
      renderTable(); renderUsulan(); toast(t.value ? `Ditandai ${JU[t.value].l.toLowerCase()}` : "Dihapus dari usulan");
    }
    if (t.id === "anDusCat" && US[k] && US[k].catatan !== t.value.trim()) commitUsulan([{ key: k, jenis: US[k].jenis, catatan: t.value.trim() }]).then(ok => { if (ok) { renderUsulan(); toast("Catatan usulan tersimpan"); } });
  });
  $("#anDialog").addEventListener("click", e => {
    if (e.target === $("#anDialog")) return $("#anDialog").close();
    const h = e.target.closest("[data-open]"); if (h) openDetail(+h.dataset.open);
  });

  window.PAGE_UPDATED = window.PAGE_UPDATED || {};
  window.PAGE_UPDATED.anomali = () => ({ date: DOC.per, title: `Tanggal export data ${DOC.sistem || "SIMANJI"} (${DOC.source})` });
  window.ANOMALI_SUMMARY = () => ({ usulan: Object.keys(US).length, p1: ROWS.filter(r => r.p.lvl === 1 && !r.p.selesai).length, n: ROWS.length, menunggu: ROWS.filter(r => r.status === "Menunggu Verifikasi").length, open: ROWS.filter(r => r.issue !== "CLOSE").length });

  render();
  loadUsulan(false);
  addEventListener("hashchange", () => { if (location.hash === "#anomali" && SY.live && !SY.busy) loadUsulan(true); });
  if (location.hash === "#anomali" && typeof setUpdated === "function") setUpdated("anomali");
})();
