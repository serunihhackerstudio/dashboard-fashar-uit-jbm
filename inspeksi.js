/* =========================================================
   INSPEKSI ALAT (section Alat Uji) — monitoring pemeriksaan rutin alat uji / ukur / kerja
   Data: data/inspeksi-alat.js (tools/xls_inspeksi_to_js.py) dari export "Data Pemeriksaan" (sheet Rekap & Pemeriksaan per Peralatan).
   ========================================================= */
(function () {
  const sec = $("#page-inspeksi");
  const DOC = window.INSPEKSI_ALAT;
  if (!sec || !DOC) return;
  const svg = p => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
  const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  const tgl = d => { const m = String(d || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${+m[3]} ${BULAN[+m[2] - 1]} ${m[1]}` : (d || "—"); };
  const bln = m => { const [y, mo] = String(m).split("-"); return `${BULAN[+mo - 1]} ${y}`; };
  const cap = s => String(s || "").toLowerCase().replace(/(^|[\s/(-])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(Gi|Gis|Gitet|Upt|Ultg|Pdkb|Sf6|Rdc|Avo|Gps|Ct|Pt|Kv|Dc|Ac|Hv|Lv|Har|Jar|Pro|Uitjbm|Fashar|Ma)\b/g, m => m.toUpperCase());
  const today = DOC.sampai || new Date().toISOString().slice(0, 10);
  const daysAgo = d => Math.round((new Date(today + "T00:00:00") - new Date(d + "T00:00:00")) / 864e5);
  const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
  // hasil: true = baik, false = temuan, null = tidak diisi
  const ok = (v, good) => !v ? null : new RegExp("^" + good + "$", "i").test(v) ? true : /tidak/i.test(v) ? false : null;
  const ASPEK = [["keb", "Kebersihan", "Bersih", "Tidak Bersih"], ["kel", "Kelengkapan", "Lengkap", "Tidak Lengkap"], ["fun", "Fungsi", "Normal", "Tidak Normal"]];

  /* ---------- Model ---------- */
  const ANOM = new Map(); ((window.ANOMALI_ALAT_UJI || {}).rows || []).forEach(r => { if (r.id) { if (!ANOM.has(r.id)) ANOM.set(r.id, []); ANOM.get(r.id).push(r); } });
  const INS = DOC.periksa.map(([ai, t, keb, kel, fun, ket]) => ({ ai, tgl: t, bln: t.slice(0, 7), keb, kel, fun, ket, okKeb: ok(keb, "Bersih"), okKel: ok(kel, "Lengkap"), okFun: ok(fun, "Normal") }));
  const ALAT = DOC.alat.map((a, i) => {
    const ins = INS.filter(x => x.ai === i); // sudah terurut terbaru dulu
    const last = ins[0] || null;
    const temuan = last ? ASPEK.filter(([k]) => last["ok" + k[0].toUpperCase() + k.slice(1)] === false).map(x => x[3]) : [];
    return { ...a, i, upt: a.upt || "Tanpa UPT", ultg: a.ultg || "—", kat: a.kat || "Tanpa kategori", jenis: cap(String(a.nama || "Tanpa nama").split(" - ")[0]), pakai: cap((String(a.nama || "").split(" - ")[1] || "")),
      ins, n: ins.length, last, temuan, sudah: !!last, anom: ANOM.get(a.id) || [] };
  });
  const N = ALAT.length, SUDAH = ALAT.filter(a => a.sudah).length, TEMUAN = ALAT.filter(a => a.temuan.length);
  const lastMonth = today.slice(0, 7);
  const S = { st: "", upt: "", ultg: "", kat: "", q: "", sort: { k: "last", dir: -1 }, page: 1, all: false };
  const PER = 20;

  /* ---------- Kerangka ---------- */
  sec.innerHTML = `
   <div class="tdb-bar card ab-bar">
    <div class="tdb-bar-info"><span class="chip sync live"><i class="live-dot"></i>Data pemeriksaan alat</span><span class="muted sm">Data s.d. ${esc(tgl(DOC.sampai))} · ${fmt(N)} alat · ${fmt(INS.length)} pemeriksaan · file ${esc(DOC.source)}</span></div>
   </div>
   <div class="ab-kpis an-kpis" id="iaKpi"></div>

   <div class="card ia-heat-card">
    <div class="card-head"><div><h3>Rekap pemeriksaan per ULTG ${esc(DOC.rekapTahun || "")}</h3><p>Persentase alat yang diperiksa setiap bulan (alat diperiksa ÷ total alat) · sesuai sheet Rekap · klik baris untuk memfilter</p></div>
     <div class="ia-heat-leg"><span><i class="h0"></i>0%</span><span><i class="h1"></i>1–49%</span><span><i class="h2"></i>50–79%</span><span><i class="h3"></i>80–100%</span></div></div>
    <div class="card-body"><div class="table-wrap ia-heat-wrap" id="iaHeat"></div></div>
   </div>

   <div class="an-grid">
    <div class="card"><div class="card-head"><div><h3>Tren pemeriksaan per bulan</h3><p>Jumlah pemeriksaan & alat yang diperiksa</p></div></div><div class="card-body" id="iaTren"></div></div>
    <div class="card"><div class="card-head"><div><h3>Cakupan pemeriksaan per UPT</h3><p>Alat yang pernah diperiksa vs belum pernah · klik untuk memfilter</p></div></div><div class="card-body" id="iaUpt"></div></div>
    <div class="card"><div class="card-head"><div><h3>Hasil pemeriksaan</h3><p>Seluruh pemeriksaan pada data yang ditampilkan</p></div></div><div class="card-body" id="iaHasil"></div></div>
    <div class="card"><div class="card-head"><div><h3>Cakupan per kategori alat</h3><p>Persentase alat yang pernah diperiksa · klik untuk memfilter</p></div></div><div class="card-body" id="iaKat"></div></div>
   </div>

   <div class="card ia-temuan-card"><div class="card-head"><div><h3>Alat dengan temuan pada pemeriksaan terakhir</h3><p>Hasil terakhir <b>Tidak Normal</b>, <b>Tidak Lengkap</b>, atau <b>Tidak Bersih</b> · dicocokkan dengan laporan di menu Anomali Alat Uji</p></div></div><div class="card-body" id="iaTemuan"></div></div>

   <div class="ab-filters an-filters">
    <div class="ab-chips" id="iaSt" role="group" aria-label="Filter status pemeriksaan"></div>
    <div class="ab-filter-right">
     <select id="iaUptSel" aria-label="Filter UPT"></select>
     <select id="iaUltgSel" aria-label="Filter ULTG"></select>
     <select id="iaKatSel" aria-label="Filter kategori"></select>
     <div class="search"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="iaSearch" type="search" placeholder="Cari alat, ID, merk, type, GI…" aria-label="Cari alat"></div>
    </div>
   </div>
   <p class="muted ab-shown" id="iaShown"></p>
   <div class="card">
    <div class="table-wrap ab-table ia-table"><table class="table"><thead id="iaHead"></thead><tbody id="iaRows"></tbody></table><div class="empty" id="iaEmpty" hidden>Tidak ada alat yang cocok dengan filter.</div></div>
    <div class="card-foot tdb-foot"><span class="muted" id="iaCount"></span><span class="te-pager an-pager" id="iaPager"></span></div>
   </div>`;
  document.body.insertAdjacentHTML("beforeend", `<dialog class="modal modal-lg" id="iaDialog" aria-labelledby="iaDlgTitle"><div class="modal-wrap">
   <header class="modal-head"><div><h3 id="iaDlgTitle"></h3><p id="iaDlgSub"></p></div><button class="icon-btn" type="button" onclick="this.closest('dialog').close()" aria-label="Tutup">${svg('<path d="M6 6l12 12M18 6 6 18"/>')}</button></header>
   <div class="modal-body" id="iaDlgBody"></div>
   <footer class="modal-foot"><div class="modal-btns"><button class="btn primary" type="button" onclick="this.closest('dialog').close()">Tutup</button></div></footer></div></dialog>`);

  const hasilBadge = (v, okv) => okv === true ? `<span class="badge ok">${esc(v)}</span>` : okv === false ? `<span class="badge bad">${esc(v)}</span>` : `<span class="muted sm">${esc(v || "—")}</span>`;
  const stBadge = a => !a.sudah ? `<span class="badge warn">Belum pernah</span>` : a.temuan.length ? `<span class="badge bad">Ada temuan</span>` : `<span class="badge ok">Baik</span>`;

  /* ---------- Filter ---------- */
  function filtered(skip) {
    const q = S.q.trim().toLowerCase();
    return ALAT.filter(a => (skip === "st" || !S.st || (S.st === "sudah" ? a.sudah : S.st === "belum" ? !a.sudah : S.st === "temuan" ? a.temuan.length : S.st === "bulan" ? a.last && a.last.bln === lastMonth : true))
      && (skip === "upt" || !S.upt || a.upt === S.upt) && (!S.ultg || a.ultg === S.ultg) && (skip === "kat" || !S.kat || a.kat === S.kat)
      && (!q || [a.id, a.nama, a.merk, a.tipe, a.gi, a.kat, a.upt, a.ultg].join(" ").toLowerCase().includes(q)));
  }
  const insOf = L => { const set = new Set(L.map(a => a.i)); return INS.filter(x => set.has(x.ai)); };

  /* ---------- KPI ---------- */
  function renderKpi() {
    const bln_ = ALAT.filter(a => a.last && a.last.bln === lastMonth).length, insBln = INS.filter(x => x.bln === lastMonth).length;
    const K = [
      ["Total alat", fmt(N), "doc", "primary", `${new Set(ALAT.map(a => a.ultg)).size} ULTG / unit · ${new Set(ALAT.map(a => a.kat)).size} kategori`, ""],
      ["Pernah diperiksa", fmt(SUDAH), "check", "p3", `${pct(SUDAH, N)}% dari total alat`, "sudah"],
      ["Belum pernah diperiksa", fmt(N - SUDAH), "alert", "p2", `${pct(N - SUDAH, N)}% dari total alat`, "belum"],
      ["Total pemeriksaan", fmt(INS.length), "pulse", "primary", `rata-rata ${(INS.length / Math.max(1, SUDAH)).toFixed(1).replace(".", ",")}× per alat diperiksa`, ""],
      [`Diperiksa ${bln(lastMonth)}`, fmt(bln_), "rotate", "violet", `${pct(bln_, N)}% alat · ${fmt(insBln)} pemeriksaan`, "bulan"],
      ["Alat dengan temuan", fmt(TEMUAN.length), "wrench", "p1", "Hasil terakhir tidak normal / lengkap / bersih", "temuan"]
    ];
    $("#iaKpi").innerHTML = K.map(([l, v, ic, t, sub, f]) => `<div class="card kpi tone-${t}${f ? " an-kpi-click" : ""}${f && S.st === f ? " on" : ""}"${f ? ` data-st="${f}" role="button" tabindex="0" title="Klik untuk memfilter tabel"` : ""}><div class="kpi-icon">${icon(ic)}</div><div><div class="kpi-label">${esc(l)}</div><div class="kpi-value">${v}</div><div class="kpi-sub">${esc(sub)}</div></div></div>`).join("");
  }

  /* ---------- Rekap heatmap ---------- */
  const hcls = v => v <= 0 ? "h0" : v < 50 ? "h1" : v < 80 ? "h2" : "h3";
  function renderHeat() {
    const R = DOC.rekap.slice().sort((a, b) => (a.upt || "~").localeCompare(b.upt || "~") || (a.ultg || "~").localeCompare(b.ultg || "~"));
    const maxM = DOC.rekapTahun === today.slice(0, 4) ? +today.slice(5, 7) : 12; // bulan yang sudah berjalan
    let prev = null;
    $("#iaHeat").innerHTML = `<table class="ia-heat"><thead><tr><th>UPT / ULTG</th><th class="num">Alat</th>${DOC.bulan.map((b, i) => `<th class="num${i >= maxM ? " fut" : ""}">${esc(b)}</th>`).join("")}<th class="num">Rata-rata</th></tr></thead><tbody>
      ${R.map(r => { const v = r.pct.slice(0, maxM), avg = v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : 0, grp = r.upt !== prev; prev = r.upt;
        const on = S.upt === (r.upt || "Tanpa UPT") && (!S.ultg || S.ultg === (r.ultg || "—"));
        return `<tr class="${grp ? "grp " : ""}${on ? "on" : ""}" data-hupt="${esc(r.upt || "Tanpa UPT")}" data-hultg="${esc(r.ultg || "—")}" tabindex="0"><td><b>${esc(r.ultg || "(tanpa ULTG)")}</b><small>${esc(r.upt || "Tanpa UPT")}</small></td><td class="num">${r.total}</td>
          ${r.pct.map((p, i) => `<td class="num"><span class="ia-cell ${i >= maxM ? "fut" : hcls(p)}" title="${esc(r.ultg || r.upt)} · ${esc(DOC.bulan[i])}: ${p}%">${i >= maxM ? "" : p}</span></td>`).join("")}<td class="num"><b class="ia-avg ${hcls(avg)}">${avg}%</b></td></tr>`; }).join("")}
      </tbody></table>`;
  }

  /* ---------- Grafik ---------- */
  function renderCharts() {
    const L = filtered(), I = insOf(L);
    // tren: dari bulan pertama data sampai bulan terakhir
    const months = []; if (INS.length) { const a = INS[INS.length - 1].bln, b = lastMonth; let [y, m] = a.split("-").map(Number); const [by, bm] = b.split("-").map(Number); while (y < by || (y === by && m <= bm)) { months.push(`${y}-${String(m).padStart(2, "0")}`); m++; if (m > 12) { m = 1; y++; } } }
    const cnt = Object.fromEntries(months.map(m => [m, { n: 0, a: new Set() }])); I.forEach(x => { if (cnt[x.bln]) { cnt[x.bln].n++; cnt[x.bln].a.add(x.ai); } });
    const mt = Math.max(1, ...months.map(m => cnt[m].n));
    $("#iaTren").innerHTML = `<div class="an-cols ia-cols">${months.map(m => { const c = cnt[m], [y, mo] = m.split("-"); return `<div class="an-col" title="${bln(m)}: ${c.n} pemeriksaan · ${c.a.size} alat"><b>${c.n || ""}</b><i style="height:${c.n / mt * 100}%"></i><span>${+mo === 1 || m === months[0] ? `${BULAN[+mo - 1]}<br>${y}` : BULAN[+mo - 1]}</span></div>`; }).join("")}</div>
      <p class="muted sm an-note">${(() => { const top = months.slice().sort((a, b) => cnt[b].n - cnt[a].n)[0]; return top ? `Terbanyak: ${bln(top)} (${cnt[top].n} pemeriksaan, ${cnt[top].a.size} alat).` : ""; })()} ${fmt(I.length)} pemeriksaan pada ${fmt(L.filter(a => a.sudah).length)} alat.</p>`;
    // per UPT
    const B = filtered("upt"), upts = [...new Set(ALAT.map(a => a.upt))].map(u => { const xs = B.filter(a => a.upt === u); return { u, n: xs.length, s: xs.filter(a => a.sudah).length }; }).filter(x => x.n).sort((a, b) => b.n - a.n);
    const mu = Math.max(1, ...upts.map(x => x.n));
    $("#iaUpt").innerHTML = `<ul class="an-stack">${upts.map(x => `<li class="te-click${S.upt === x.u ? " on" : ""}" data-upt="${esc(x.u)}" title="${esc(x.u)}"><span class="bl">${esc(x.u.replace(/^UPT /, ""))}</span>
        <span class="an-stack-bar" style="width:${x.n / mu * 100}%"><i style="flex:${x.s};background:var(--ok)" title="Pernah diperiksa: ${x.s}"></i><i style="flex:${x.n - x.s};background:var(--p2)" title="Belum pernah: ${x.n - x.s}"></i></span><b>${pct(x.s, x.n)}%</b></li>`).join("")}</ul>
      <div class="an-legend"><span><i style="background:var(--ok)"></i>Pernah diperiksa</span><span><i style="background:var(--p2)"></i>Belum pernah diperiksa</span><span class="muted">angka = % alat pernah diperiksa</span></div>`;
    // hasil
    $("#iaHasil").innerHTML = `<div class="ia-hasil">${ASPEK.map(([k, l, good, bad]) => { const key = "ok" + k[0].toUpperCase() + k.slice(1), g = I.filter(x => x[key] === true).length, b = I.filter(x => x[key] === false).length, e = I.length - g - b, t = Math.max(1, I.length);
        return `<div class="ia-asp"><div class="ia-asp-h"><b>${l}</b><span>${pct(g, I.length)}% ${esc(good.toLowerCase())}</span></div>
          <span class="ia-asp-bar"><i style="flex:${g};background:var(--ok)" title="${good}: ${g}"></i><i style="flex:${b};background:var(--p1)" title="${bad}: ${b}"></i><i style="flex:${e};background:var(--border)" title="Tidak diisi: ${e}"></i></span>
          <div class="ia-asp-n"><span><i style="background:var(--ok)"></i>${good} <b>${fmt(g)}</b></span><span><i style="background:var(--p1)"></i>${bad} <b>${fmt(b)}</b></span>${e ? `<span><i style="background:var(--border)"></i>Tidak diisi <b>${fmt(e)}</b></span>` : ""}</div></div>`; }).join("")}</div>
      <p class="muted sm an-note">${fmt(L.filter(a => a.temuan.length).length)} alat masih memiliki temuan pada pemeriksaan terakhirnya.</p>`;
    // kategori
    const BK = filtered("kat"), kats = [...new Set(ALAT.map(a => a.kat))].map(k => { const xs = BK.filter(a => a.kat === k); return { k, n: xs.length, s: xs.filter(a => a.sudah).length }; }).filter(x => x.n).sort((a, b) => b.n - a.n);
    $("#iaKat").innerHTML = `<ul class="bars ab-bars ia-katbars">${kats.map(x => `<li class="te-click${S.kat === x.k ? " on" : ""}" data-kat="${esc(x.k)}" title="${esc(x.k)}: ${x.s} dari ${x.n} alat pernah diperiksa"><span class="bl">${esc(cap(x.k))}</span><span class="bt"><i style="width:${pct(x.s, x.n)}%;background:${pct(x.s, x.n) >= 80 ? "var(--ok)" : pct(x.s, x.n) >= 50 ? "var(--primary)" : "var(--p2)"}"></i></span><b>${pct(x.s, x.n)}%</b><small class="muted">${x.s}/${x.n}</small></li>`).join("")}</ul>`;
  }

  /* ---------- Temuan ---------- */
  function renderTemuan() {
    const L = filtered().filter(a => a.temuan.length).sort((a, b) => (a.anom.length ? 1 : 0) - (b.anom.length ? 1 : 0) || b.last.tgl.localeCompare(a.last.tgl));
    const noRep = L.filter(a => !a.anom.length).length;
    $("#iaTemuan").innerHTML = L.length ? `<div class="ia-tm-sum"><span><b>${L.length}</b> alat dengan temuan</span><span class="ia-tm-warn"><b>${noRep}</b> belum ada laporan di menu Anomali Alat Uji</span><span><b>${L.length - noRep}</b> sudah dilaporkan sebagai anomali</span></div>
      <div class="ia-tm-grid">${L.slice(0, 12).map(a => `<button type="button" class="ia-tm" data-alat="${a.i}">
        <span class="ia-tm-h"><b>${esc(a.jenis)}</b>${a.anom.length ? `<span class="badge info">${a.anom.length} laporan anomali</span>` : `<span class="badge warn">Belum dilaporkan</span>`}</span>
        <small>${esc(a.id)} · ${esc([a.merk, a.tipe].filter(Boolean).join(" ") || "—")} · ${esc(a.ultg)}</small>
        <span class="ia-tm-t">${a.temuan.map(t => `<span class="badge bad">${esc(t)}</span>`).join("")}</span>
        <small>Diperiksa ${esc(tgl(a.last.tgl))}${a.last.ket ? ` · “${esc(a.last.ket.length > 60 ? a.last.ket.slice(0, 60) + "…" : a.last.ket)}”` : ""}</small></button>`).join("")}</div>
      ${L.length > 12 ? `<p class="muted sm an-note">+${L.length - 12} alat lain — pilih filter <b>Ada temuan</b> pada tabel.</p>` : ""}` : `<p class="dnil">Tidak ada alat dengan temuan pada data yang ditampilkan.</p>`;
  }

  /* ---------- Filter UI & tabel ---------- */
  const opt = (v, l, cur) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(l)}</option>`;
  function renderFilters() {
    const b = filtered("st");
    $("#iaSt").innerHTML = [["", "Semua alat", b.length], ["sudah", "Pernah diperiksa", b.filter(a => a.sudah).length], ["belum", "Belum pernah", b.filter(a => !a.sudah).length], ["temuan", "Ada temuan", b.filter(a => a.temuan.length).length], ["bulan", `Diperiksa ${bln(lastMonth)}`, b.filter(a => a.last && a.last.bln === lastMonth).length]]
      .map(([v, l, c]) => `<button type="button" class="ab-chip${S.st === v ? " on" : ""}" data-st="${v}" aria-pressed="${S.st === v}"><span>${esc(l)}</span><em>${c}</em></button>`).join("");
    const upts = [...new Set(ALAT.map(a => a.upt))].sort(), ultgs = [...new Set(ALAT.filter(a => !S.upt || a.upt === S.upt).map(a => a.ultg))].sort(), kats = [...new Set(ALAT.map(a => a.kat))].sort();
    if (S.ultg && !ultgs.includes(S.ultg)) S.ultg = "";
    $("#iaUptSel").innerHTML = opt("", "Semua UPT", S.upt) + upts.map(u => opt(u, u, S.upt)).join("");
    $("#iaUltgSel").innerHTML = opt("", "Semua ULTG", S.ultg) + ultgs.map(u => opt(u, u, S.ultg)).join("");
    $("#iaKatSel").innerHTML = opt("", "Semua kategori", S.kat) + kats.map(u => opt(u, cap(u), S.kat)).join("");
  }
  const COLS = [["st", "Status"], ["jenis", "Alat"], ["ultg", "Lokasi"], ["n", "Jumlah periksa"], ["last", "Terakhir diperiksa"], ["hasil", "Hasil terakhir"], ["anom", "Anomali"]];
  function renderTable() {
    const { k, dir } = S.sort;
    const val = a => k === "last" ? (a.last ? a.last.tgl : "") : k === "st" ? (!a.sudah ? 0 : a.temuan.length ? 1 : 2) : k === "n" ? a.n : k === "anom" ? a.anom.length : k === "hasil" ? a.temuan.length : a[k];
    const L = filtered().sort((a, b) => { const x = val(a), y = val(b); return (typeof x === "number" ? x - y : String(x || "").localeCompare(String(y || ""), "id", { numeric: true })) * dir || a.jenis.localeCompare(b.jenis); });
    const per = S.all ? Math.max(1, L.length) : PER, pages = Math.max(1, Math.ceil(L.length / per)); S.page = Math.min(S.page, pages);
    const P = L.slice((S.page - 1) * per, S.page * per);
    $("#iaHead").innerHTML = `<tr>${COLS.map(([key, l]) => `<th class="sortable${k === key ? " on" : ""}" data-sort="${key}">${l}${k === key ? (dir < 0 ? " ▾" : " ▴") : ""}</th>`).join("")}</tr>`;
    $("#iaRows").innerHTML = P.map(a => `<tr data-alat="${a.i}" tabindex="0">
      <td>${stBadge(a)}</td>
      <td><b>${esc(a.jenis)}</b>${a.pakai ? `<span class="muted sm"> · ${esc(a.pakai)}</span>` : ""}<div class="muted sm">${esc(a.id)} · ${esc([a.merk, a.tipe].filter(Boolean).join(" ") || "—")}</div><div class="muted sm">${esc(cap(a.kat))}</div></td>
      <td class="sm"><b>${esc(a.ultg)}</b><div class="muted">${esc(a.upt)}${a.gi ? " · " + esc(a.gi) : ""}</div></td>
      <td class="num"><b>${a.n || "—"}</b></td>
      <td class="sm">${a.last ? `${esc(tgl(a.last.tgl))}<div class="muted">${daysAgo(a.last.tgl) <= 0 ? "hari ini" : daysAgo(a.last.tgl) + " hari lalu"}</div>` : `<span class="muted">Belum pernah</span>`}</td>
      <td>${a.last ? `<div class="ia-hs">${hasilBadge(a.last.keb, a.last.okKeb)}${hasilBadge(a.last.kel, a.last.okKel)}${hasilBadge(a.last.fun, a.last.okFun)}</div>` : `<span class="muted sm">—</span>`}</td>
      <td>${a.anom.length ? `<span class="badge info">${a.anom.length} laporan</span>` : `<span class="muted sm">—</span>`}</td></tr>`).join("");
    $("#iaEmpty").hidden = L.length > 0;
    $("#iaShown").innerHTML = `Menampilkan <b>${fmt(L.length)}</b> dari ${fmt(N)} alat`;
    $("#iaCount").textContent = L.length ? (S.all ? `Menampilkan semua ${fmt(L.length)} alat` : `Baris ${(S.page - 1) * per + 1}–${(S.page - 1) * per + P.length} dari ${fmt(L.length)}`) : "";
    $("#iaPager").innerHTML = (L.length > PER ? `<button type="button" class="btn ${S.all ? "ghost" : "primary"} sm" data-all="1">${S.all ? `Tampilkan ${PER} per halaman` : `Tampilkan semua data (${fmt(L.length)})`}</button>` : "")
      + (pages > 1 ? `<button type="button" class="btn ghost sm" data-page="${S.page - 1}" ${S.page <= 1 ? "disabled" : ""}>‹</button><span class="muted sm">Hal. <b>${S.page}</b>/${pages}</span><button type="button" class="btn ghost sm" data-page="${S.page + 1}" ${S.page >= pages ? "disabled" : ""}>›</button>` : "");
  }
  function render() { renderKpi(); renderHeat(); renderCharts(); renderTemuan(); renderFilters(); renderTable(); }
  const reset = () => { S.page = 1; render(); };

  /* ---------- Detail alat ---------- */
  function openDetail(i) {
    const a = ALAT[i]; if (!a) return;
    $("#iaDlgTitle").textContent = a.nama || a.jenis;
    $("#iaDlgSub").innerHTML = `${esc(a.id)} · ${esc(a.upt)} · ${esc(a.ultg)} ${stBadge(a)}`;
    const dd = (l, v, cls) => `<div${cls ? ` class="${cls}"` : ""}><dt>${l}</dt><dd class="${v ? "pre" : "nil"}">${v || "—"}</dd></div>`;
    const tm = ASPEK.map(([k, l]) => { const key = "ok" + k[0].toUpperCase() + k.slice(1); return [l, a.ins.filter(x => x[key] === false).length]; });
    $("#iaDlgBody").innerHTML = `
      <section class="dsec"><h4>Identitas alat</h4><dl class="dgrid">${dd("ID alat", esc(a.id))}${dd("Nama alat", esc(a.nama))}${dd("Kategori", esc(a.kat))}${dd("Merk", esc(a.merk))}${dd("Type", esc(a.tipe))}${dd("UPT", esc(a.upt))}${dd("ULTG", esc(a.ultg))}${dd("Gardu induk", esc(a.gi))}</dl></section>
      <section class="dsec"><h4>Ringkasan pemeriksaan</h4><div class="ia-dsum">
        <div><b>${a.n}</b><span>kali diperiksa</span></div><div><b>${a.last ? esc(tgl(a.last.tgl)) : "—"}</b><span>terakhir diperiksa${a.last ? ` (${daysAgo(a.last.tgl)} hari lalu)` : ""}</span></div>
        <div><b>${a.ins.length ? esc(tgl(a.ins[a.ins.length - 1].tgl)) : "—"}</b><span>pemeriksaan pertama</span></div>
        ${tm.map(([l, n]) => `<div class="${n ? "bad" : ""}"><b>${n}</b><span>temuan ${l.toLowerCase()}</span></div>`).join("")}</div></section>
      <section class="dsec"><h4>Riwayat pemeriksaan <small>${a.n} kali</small></h4>${a.n ? `<div class="table-wrap flat"><table class="table ia-hist"><thead><tr><th>Tanggal</th><th>Kebersihan</th><th>Kelengkapan</th><th>Fungsi</th><th>Keterangan</th></tr></thead><tbody>
        ${a.ins.map(x => `<tr><td class="sm">${esc(tgl(x.tgl))}</td><td>${hasilBadge(x.keb, x.okKeb)}</td><td>${hasilBadge(x.kel, x.okKel)}</td><td>${hasilBadge(x.fun, x.okFun)}</td><td class="sm">${esc(x.ket || "—")}</td></tr>`).join("")}</tbody></table></div>` : `<p class="muted sm">Alat ini belum pernah diperiksa.</p>`}</section>
      ${a.anom.length ? `<section class="dsec"><h4>Laporan anomali alat ini <small>menu Anomali Alat Uji</small></h4><ul class="an-hist">${a.anom.slice().sort((x, y) => y.tgl.localeCompare(x.tgl)).map(r => `<li><span>${esc(tgl(r.tgl))}</span><b>${esc(r.anomali || "—")}</b><span class="badge info">${esc(r.status || "—")}</span></li>`).join("")}</ul><p class="sm"><a href="#anomali" data-goanom="${esc(a.id)}">Buka di menu Anomali Alat Uji →</a></p></section>` : ""}
      <p class="muted sm">Sumber: ${esc(DOC.source)}</p>`;
    $("#iaDialog").showModal();
  }

  /* ---------- Event ---------- */
  sec.addEventListener("click", e => {
    const t = e.target;
    const st = t.closest("[data-st]"); if (st) { S.st = S.st === st.dataset.st && st.classList.contains("kpi") ? "" : st.dataset.st; return reset(); }
    const hr = t.closest("[data-hupt]"); if (hr) { const on = S.upt === hr.dataset.hupt && S.ultg === hr.dataset.hultg; S.upt = on ? "" : hr.dataset.hupt; S.ultg = on ? "" : hr.dataset.hultg; reset(); if (!on) $("#iaShown").scrollIntoView({ behavior: "smooth", block: "start" }); return; }
    const up = t.closest("[data-upt]"); if (up) { S.upt = S.upt === up.dataset.upt ? "" : up.dataset.upt; S.ultg = ""; return reset(); }
    const kt = t.closest("[data-kat]"); if (kt) { S.kat = S.kat === kt.dataset.kat ? "" : kt.dataset.kat; return reset(); }
    const so = t.closest("[data-sort]"); if (so) { const k = so.dataset.sort; S.sort = { k, dir: S.sort.k === k ? -S.sort.dir : (["last", "n", "anom", "hasil"].includes(k) ? -1 : 1) }; return renderTable(); }
    if (t.closest("[data-all]")) { S.all = !S.all; S.page = 1; renderTable(); return $("#iaShown").scrollIntoView({ behavior: "smooth", block: "start" }); }
    const pg = t.closest("[data-page]"); if (pg && !pg.disabled) { S.page = +pg.dataset.page; renderTable(); return $("#iaShown").scrollIntoView({ behavior: "smooth", block: "start" }); }
    const al = t.closest("[data-alat]"); if (al) openDetail(+al.dataset.alat);
  });
  sec.addEventListener("keydown", e => { if (e.key !== "Enter") return; const x = e.target.closest("[data-alat], [data-st].kpi, [data-hupt]"); if (x) x.click(); });
  $("#iaUptSel").addEventListener("change", e => { S.upt = e.target.value; S.ultg = ""; reset(); });
  $("#iaUltgSel").addEventListener("change", e => { S.ultg = e.target.value; reset(); });
  $("#iaKatSel").addEventListener("change", e => { S.kat = e.target.value; reset(); });
  $("#iaSearch").addEventListener("input", e => { S.q = e.target.value; S.page = 1; renderCharts(); renderTemuan(); renderFilters(); renderTable(); });
  $("#iaDialog").addEventListener("click", e => {
    if (e.target === $("#iaDialog")) return $("#iaDialog").close();
    const g = e.target.closest("[data-goanom]"); if (g) { $("#iaDialog").close(); const inp = document.getElementById("anSearch"); if (inp) { inp.value = g.dataset.goanom; setTimeout(() => inp.dispatchEvent(new Event("input")), 50); } }
  });

  window.PAGE_UPDATED = window.PAGE_UPDATED || {};
  window.PAGE_UPDATED.inspeksi = () => ({ date: DOC.sampai, title: `Tanggal pemeriksaan terakhir pada data (${DOC.source})` });
  window.INSPEKSI_SUMMARY = () => ({ alat: N, sudah: SUDAH, pct: pct(SUDAH, N), temuan: TEMUAN.length });

  render();
  if (location.hash === "#inspeksi" && typeof setUpdated === "function") setUpdated("inspeksi");
})();
