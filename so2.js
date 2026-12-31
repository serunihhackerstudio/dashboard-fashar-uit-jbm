/* =========================================================
   SENSOR SO2 (section Alat Uji) — pemantauan sisa lifetime sensor SO2 pada SF6 Multi Analyzer
   Data: sheet DATA spreadsheet "Monitoring Lifetime Sensor SO2 SF6 Analyzer".
   - Live bila FASHAR_CONFIG.so2SheetId diisi (dibaca langsung dari Google Sheets, tanpa Apps Script);
     selain itu memakai salinan data/sensor-so2.js (tools/csv_so2_to_js.py).
   - Kolom LIFETIME berisi sisa hari PER TANGGAL yang tertulis di judul kolomnya, jadi tanggal habis = tanggal acuan + lifetime
     (sama dengan rumus ringkasan di sheet) dan sisa hari dihitung ulang terhadap hari ini.
   ========================================================= */
(function () {
  const sec = $("#page-so2"); if (!sec) return;
  const SHEET = (window.FASHAR_CONFIG || {}).so2SheetId || "";
  const svg = p => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
  const HARI = 864e5, SEGERA = 90;
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const utc = s => Date.parse(s + "T00:00:00Z"), plus = (s, n) => new Date(utc(s) + n * HARI).toISOString().slice(0, 10), beda = (a, b) => Math.round((utc(a) - utc(b)) / HARI);
  const hariIni = () => iso(new Date());
  const ST = { habis: ["Expired", "bad", "var(--p1)"], segera: [`Segera habis (≤ ${SEGERA} hari)`, "warn", "var(--p2)"], aktif: ["Aktif", "ok", "var(--ok)"], nol: ["Tanpa sensor SO2", "muted", "var(--border-2)"] };
  const singkat = { habis: "Expired", segera: "Segera habis", aktif: "Aktif", nol: "Tanpa sensor" };
  const S = { mode: "kini", st: "", upt: "", ultg: "", merk: "", q: "", sort: { k: "sisa", dir: 1 }, semua: false };
  let D = { acuan: "", alat: [] }, SYNC = { live: false, at: null, err: "" };

  /* ---------- Baca tabel ---------- */
  function csv(t) {
    const out = [[""]]; let q = false;
    for (let i = 0; i < t.length; i++) { const c = t[i], r = out[out.length - 1];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { r[r.length - 1] += '"'; i++; } else q = false; } else r[r.length - 1] += c; }
      else if (c === '"') q = true; else if (c === ",") r.push(""); else if (c === "\n") out.push([""]); else if (c !== "\r") r[r.length - 1] += c; }
    return out;
  }
  const bersih = v => { const s = String(v == null ? "" : v).trim(); return /^(-|—|nihil)?$/i.test(s) ? "" : s; };
  function urai(T) {
    const H = (T[0] || []).map(h => String(h).replace(/\s+/g, " ").trim().toUpperCase()), kol = re => H.findIndex(h => re.test(h));
    const K = { id: kol(/^ID_ALAT/), upt: kol(/^UNIT/), ultg: kol(/^ULTG/), nama: kol(/^NAMA_ALAT/), merk: kol(/^MERK/), tipe: kol(/^TYPE/), sn: kol(/^SERIAL/), kal: kol(/^TGL_KALIBRASI/), life: kol(/^LIFETIME/), st: kol(/^STATUS_KALIBRASI/),
      anom: kol(/^ANOMALI/), ket: kol(/^KETERANGAN/), kondisi: kol(/^KONDISI/), kontrak: kol(/^NO_KONTRAK/), kadal: kol(/^TGL_KADALUARSA/) };
    if (K.life < 0 || K.ultg < 0 || K.upt < 0) throw new Error("Kolom LIFETIME, UNIT, atau ULTG tidak ditemukan di sheet DATA.");
    const m = H[K.life].match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
    if (!m) throw new Error("Tanggal acuan tidak ada di judul kolom LIFETIME (contoh: PER TANGGAL 09/07/2026).");
    const acuan = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`, alat = [];
    for (const r of T.slice(1)) {
      if (!r.some(c => String(c || "").trim())) break; // baris di bawah tabel (ringkasan, catatan) tidak dibaca
      const g = k => K[k] < 0 ? "" : bersih(r[K[k]]), id = (g("id").match(/SMJ\d+/i) || [""])[0].toUpperCase(), life = /^-?\d+$/.test(g("life")) ? +g("life") : null;
      alat.push({ i: alat.length, id, baru: /BARU/i.test(g("id")) ? (g("id").match(/BARU.*/i)[0]) : "", upt: g("upt").toUpperCase() || "TANPA UPT", ultg: g("ultg").toUpperCase() || "—", nama: g("nama"), merk: g("merk").toUpperCase() || "—", tipe: g("tipe"), sn: g("sn"),
        kal: g("kal"), life, stSheet: g("st").toUpperCase(), anom: g("anom"), ket: g("ket"), kondisi: g("kondisi"), kontrak: g("kontrak"), kadal: g("kadal"), habis: life === null ? "" : plus(acuan, life) });
    }
    if (!alat.length) throw new Error("Tidak ada baris alat di sheet DATA.");
    return { acuan, alat };
  }
  const tglHitung = () => S.mode === "kini" ? hariIni() : D.acuan;
  const sisa = a => a.life === null ? null : beda(a.habis, tglHitung());
  const status = a => { const n = sisa(a); return n === null ? "nol" : n <= 0 ? "habis" : n <= SEGERA ? "segera" : "aktif"; };
  const siap = a => ["aktif", "segera"].includes(status(a));
  // lifetime 0 = sudah habis saat didata; tanggal pastinya tidak tercatat
  const tHabis = a => a.life === null ? "—" : a.life === 0 ? `Sebelum ${fmtTanggal(D.acuan)}` : fmtTanggal(a.habis);
  const tSisa = a => { const n = sisa(a); return n === null ? "—" : n > 0 ? `${fmt(n)} hari` : a.life === 0 ? "Habis" : n === 0 ? "Habis hari ini" : `Lewat ${fmt(-n)} hari`; };
  const cocok = (a, f) => !f || (f === "rusak" ? rusak(a) || !!a.anom : f === "aktif" ? siap(a) : status(a) === f); // filter Aktif mencakup yang segera habis
  const nmU = s => String(s).replace(/^(UPT|ULTG) /, ""), cap = s => String(s).toLowerCase().replace(/(^|\s)[a-z]/g, m => m.toUpperCase()), U = s => cap(nmU(s));
  const rusak = a => /rusak/i.test(a.kondisi);
  const badge = a => { const s = status(a); return `<span class="badge ${ST[s][1]}">${singkat[s]}</span>`; };

  /* ---------- Kerangka ---------- */
  const X = '<path d="M6 6l12 12M18 6 6 18"/>';
  sec.innerHTML = `
   <div class="tdb-bar card ab-bar"><div class="tdb-bar-info"><span class="chip sync" id="soSync"></span><span class="muted sm" id="soNote"></span></div>
    <div class="tdb-actions"><div class="seg" id="soMode" role="group" aria-label="Tanggal perhitungan"></div><button class="btn ghost" type="button" id="soReload" hidden>${svg('<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8M21 3v5h-5"/>')}Muat ulang</button></div></div>
   <div id="soInfo"></div>
   <div class="ab-kpis an-kpis so-kpis" id="soKpi"></div>
   <div class="so-grid">
    <div class="card so-isi"><div class="card-head"><div><h3>Sisa lifetime sensor per alat</h3><p id="soLifeSub"></p></div></div><div class="card-body" id="soLife"></div></div>
    <div class="so-side">
     <div class="card"><div class="card-head"><div><h3>Kesiapan per ULTG</h3><p>Minimal 1 sensor SO2 aktif per ULTG · hari = sisa terlama</p></div></div><div class="card-body" id="soUltg"></div></div>
     <div class="card so-isi"><div class="card-head"><div><h3>Status sensor per merk</h3><p>Jumlah alat · klik untuk memfilter</p></div></div><div class="card-body" id="soMerk"></div></div>
    </div>
   </div>
   <div class="so-grid so-grid-2">
    <div class="card so-isi"><div class="card-head"><div><h3>Jadwal habis berikutnya</h3><p>Sensor yang masih aktif, untuk rencana pengadaan</p></div></div><div class="card-body" id="soJadwal"></div></div>
    <div class="card so-isi"><div class="card-head"><div><h3>Status sensor per UPT</h3><p>Jumlah alat · klik untuk memfilter</p></div></div><div class="card-body" id="soUpt"></div></div>
   </div>
   <div class="ab-filters an-filters" id="soFilter"><div class="ab-chips" id="soSt" role="group" aria-label="Filter status sensor"></div>
    <div class="ab-filter-right"><select id="soUptSel" aria-label="Filter UPT"></select><select id="soUltgSel" aria-label="Filter ULTG"></select><select id="soMerkSel" aria-label="Filter merk"></select>
     <div class="search">${svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>').replace("<svg", '<svg class="ic"')}<input id="soQ" type="search" placeholder="Cari ULTG, merk, type, serial number…" aria-label="Cari alat"></div><button class="btn ghost" type="button" id="soReset">${svg('<path d="M3 12a9 9 0 1 0 2.6-6.4L3 8M3 3v5h5"/>')}Reset filter</button></div></div>
   <p class="muted ab-shown" id="soShown"></p>
   <div class="card"><div class="table-wrap ab-table so-table"><table class="table"><thead id="soHead"></thead><tbody id="soRows"></tbody></table><div class="empty" id="soEmpty" hidden>Tidak ada alat yang cocok dengan filter.</div></div></div>`;
  document.body.insertAdjacentHTML("beforeend", `<dialog class="modal modal-lg" id="soDlg" aria-labelledby="soDlgT"><div class="modal-wrap">
   <header class="modal-head"><div><h3 id="soDlgT"></h3><p id="soDlgS"></p></div><button class="icon-btn" type="button" data-tutup aria-label="Tutup">${svg(X)}</button></header>
   <div class="modal-body" id="soDlgB"></div><footer class="modal-foot"><div class="modal-btns"><button class="btn primary" type="button" data-tutup>Tutup</button></div></footer></div></dialog>`);

  /* ---------- Bagian ---------- */
  function saring(kecuali) {
    const q = S.q.trim().toLowerCase();
    return D.alat.filter(a => (kecuali === "st" || cocok(a, S.st)) && (kecuali === "upt" || !S.upt || a.upt === S.upt) && (kecuali === "upt" || !S.ultg || a.ultg === S.ultg) && (kecuali === "merk" || !S.merk || a.merk === S.merk)
      && (!q || [a.id, a.baru, a.upt, a.ultg, a.merk, a.tipe, a.sn, a.ket, a.anom].join(" ").toLowerCase().includes(q)));
  }
  const ultgs = () => { const m = new Map(); D.alat.forEach(a => { const k = a.upt + "|" + a.ultg; if (!m.has(k)) m.set(k, { upt: a.upt, ultg: a.ultg, L: [] }); m.get(k).L.push(a); }); return [...m.values()].map(u => ({ ...u, siap: u.L.filter(siap).length })); };
  let tandaInfo = "";
  function kepala() {
    const c = $("#soSync"); c.className = "chip sync " + (SYNC.err ? "error" : SYNC.live ? "live" : "static");
    c.innerHTML = `<i class="live-dot"></i>${SYNC.err ? "Gagal memuat data terbaru" : SYNC.live ? "Live dari Google Sheets" : "Salinan data sheet"}`;
    $("#soNote").textContent = SYNC.err ? SYNC.err : SYNC.live ? `Dibaca pukul ${SYNC.at.toTimeString().slice(0, 5)}, diperbarui otomatis tiap menit` : `Diambil ${fmtTanggal((window.SENSOR_SO2 || {}).ambil)}`;
    $("#soMode").innerHTML = [["kini", `Hari ini (${fmtTanggal(hariIni())})`], ["sheet", `Sesuai sheet (${fmtTanggal(D.acuan)})`]].map(([v, l]) => `<button type="button" data-mode="${v}" class="${S.mode === v ? "on" : ""}" aria-pressed="${S.mode === v}">${l}</button>`).join("");
    $("#soReload").hidden = !SHEET;
    const n = beda(hariIni(), D.acuan), lewat = D.alat.filter(a => a.life > 0 && beda(a.habis, hariIni()) <= 0);
    tandaInfo = `${D.acuan}|${lewat.length}`; // notifikasi yang ditutup muncul lagi bila datanya berubah
    let tutup = ""; try { tutup = localStorage.getItem("fashar-so2-info") || ""; } catch (e) { }
    $("#soInfo").innerHTML = n > 0 && lewat.length && tutup !== tandaInfo ? `<div class="callout warn so-info"><span>Lifetime di sheet dicatat per ${fmtTanggal(D.acuan)}, ${fmt(n)} hari lalu. <b>${lewat.length} sensor yang masih tertulis AKTIF di sheet sudah melewati tanggal habisnya.</b>${S.mode === "sheet" ? " Tampilan ini memakai angka sheet apa adanya, bukan kondisi hari ini." : ""}</span><button type="button" id="soInfoX" aria-label="Tutup notifikasi" title="Tutup">${svg(X)}</button></div>` : "";
  }
  function kpi() {
    const A = D.alat, c = s => A.filter(a => status(a) === s).length, ber = A.length - c("nol"), pc = n => ber ? Math.round(n / ber * 100) : 0;
    $("#soKpi").innerHTML = [["Total analyzer", A.length, "doc", "primary", `${ber} bersensor SO2${c("nol") ? `, ${c("nol")} tidak` : ""}`, ""], ["Sensor aktif", c("aktif") + c("segera"), "check", "p3", `${pc(c("aktif") + c("segera"))}% dari ${ber} sensor`, "aktif"],
      ["Segera habis", c("segera"), "rotate", "p2", `Sisa ${SEGERA} hari atau kurang`, "segera"], ["Sensor expired", c("habis"), "alert", "p1", `${pc(c("habis"))}% dari ${ber} sensor`, "habis"]]
      .map(([l, v, ic, t, sub, f]) => `<div class="card kpi tone-${t}${f ? " an-kpi-click" : ""}${f && S.st === f ? " on" : ""}"${f ? ` data-st="${f}" role="button" tabindex="0" title="Klik untuk memfilter"` : ""}><div class="kpi-icon">${icon(ic)}</div><div><div class="kpi-label">${l}</div><div class="kpi-value">${fmt(v)}</div><div class="kpi-sub">${sub}</div></div></div>`).join("");
  }
  function lifetime() {
    const pilih = new Set(saring().map(a => a.i)), L = D.alat.filter(a => a.life !== null).sort((a, b) => sisa(b) - sisa(a) || a.ultg.localeCompare(b.ultg)), lo = -200, hi = Math.max(200, Math.ceil(Math.max(0, ...D.alat.map(a => sisa(a) || 0)) / 100) * 100), x = v => (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * 100;
    $("#soLifeSub").textContent = `Jumlah hari dari ${fmtTanggal(tglHitung())} sampai sensor habis · klik baris untuk rincian`;
    const step = 200, ticks = []; for (let v = lo; v <= hi; v += step) ticks.push(v);
    const garis = ticks.map(v => `<i class="${v ? "" : "nol"}" style="left:${x(v)}%"></i>`).join("");
    $("#soLife").innerHTML = `<div class="so-life"><div class="so-row so-ax"><span></span><span class="so-tr">${ticks.map(v => `<em style="left:${x(v)}%">${v || "0"}</em>`).join("")}</span><span></span></div>
      ${L.map(a => { const n = sisa(a), s = status(a), z = x(0), p = x(n), tak = a.life === 0;
        return `<button type="button" class="so-row${pilih.has(a.i) ? "" : " redup"}" data-alat="${a.i}" title="${esc(`${a.ultg} · ${a.merk} ${a.tipe} (SN ${a.sn}) · ${tSisa(a)} · tanggal habis: ${tHabis(a)}`)}"><span class="so-lb"><b>${esc(U(a.ultg))}</b><small>${esc(a.merk)} ${esc(a.sn)}</small></span>
          <span class="so-tr">${garis}${tak ? `<u class="so-dot" style="left:${z}%"></u>` : `<u class="${n > 0 ? "pos" : "neg"}${n < lo ? " potong" : ""}" style="left:${Math.min(z, p)}%;width:${Math.max(.6, Math.abs(p - z))}%;background:${ST[s][2]}"></u>`}</span><span class="so-v">${tSisa(a)}</span></button>`; }).join("")}</div>
      <div class="an-legend">${["aktif", "segera", "habis"].map(s => `<span><i style="background:${ST[s][2]}"></i>${ST[s][0]}</span>`).join("")}<span><i class="so-dot-l"></i>Habis, tanggal pasti tidak tercatat</span>${L.some(a => sisa(a) < lo && a.life !== 0) ? `<span class="muted">Batang bergaris dipotong di ${-lo} hari</span>` : ""}</div>`;
  }
  function kesiapan() {
    const G = ultgs(), upts = [...new Set(G.map(u => u.upt))].sort(), ok = G.filter(u => u.siap).length;
    $("#soUltg").innerHTML = `<p class="so-sum"><b>${ok} dari ${G.length}</b> ULTG memiliki sensor aktif</p>${upts.map(u => `<div class="so-u"><h4>${esc(U(u))}</h4>${G.filter(g => g.upt === u).sort((a, b) => a.siap - b.siap || a.ultg.localeCompare(b.ultg)).map(g => { const best = g.L.filter(siap).sort((a, b) => sisa(b) - sisa(a))[0];
      return `<button type="button" class="so-g ${g.siap ? "ok" : "bad"}" data-ultg="${esc(g.ultg)}" title="Tampilkan alat ${esc(g.ultg)}">${svg(g.siap ? '<path d="m5 12.5 4.5 4.5L19 7.5"/>' : X)}<span><b>${esc(U(g.ultg))}</b><small>${g.siap ? `${g.siap} dari ${g.L.length} aktif · ${fmt(sisa(best))} hari` : `0 dari ${g.L.length} aktif`}</small></span></button>`; }).join("")}</div>`).join("")}`;
  }
  function jadwal() {
    const m = new Map(); D.alat.filter(siap).sort((a, b) => a.habis.localeCompare(b.habis)).forEach(a => { const k = a.habis.slice(0, 7); if (!m.has(k)) m.set(k, []); m.get(k).push(a); });
    $("#soJadwal").innerHTML = m.size ? `<ol class="so-jd">${[...m].map(([k, L]) => `<li><div class="so-bl"><b>${BULAN[+k.slice(5) - 1]} ${k.slice(0, 4)}</b><small>${L.length} sensor</small></div><ul>${L.map(a => `<li><button type="button" data-alat="${a.i}">${esc(U(a.ultg))} <span>${esc(a.merk)} ${esc(a.sn)} · ${fmtTanggal(a.habis)}</span></button></li>`).join("")}</ul></li>`).join("")}</ol>` : `<p class="dnil">Tidak ada sensor yang masih aktif.</p>`;
  }
  function tumpuk(id, k, lab) {
    const L = saring(k), G = [...new Set(D.alat.map(a => a[k]))].map(v => ({ v, L: L.filter(a => a[k] === v) })).filter(g => g.L.length).sort((a, b) => b.L.length - a.L.length || a.v.localeCompare(b.v)), mx = Math.max(1, ...G.map(g => g.L.length)), urut = ["aktif", "segera", "habis", "nol"], ada = urut.filter(s => L.some(a => status(a) === s));
    $(id).innerHTML = `<ul class="an-stack so-stack">${G.map(g => `<li class="te-click${S[k] === g.v ? " on" : ""}" data-${k}="${esc(g.v)}" role="button" tabindex="0"><span class="bl">${esc(lab(g.v))}</span><span class="an-stack-bar" style="width:${g.L.length / mx * 100}%">${ada.map(s => { const n = g.L.filter(a => status(a) === s).length; return n ? `<i style="flex:${n};background:${ST[s][2]}" title="${esc(lab(g.v))}, ${singkat[s]}: ${n} alat"></i>` : ""; }).join("")}</span><b>${g.L.length}</b></li>`).join("")}</ul>
      <div class="an-legend">${ada.map(s => `<span><i style="background:${ST[s][2]}"></i>${singkat[s]} <b>${L.filter(a => status(a) === s).length}</b></span>`).join("")}</div>`;
  }
  const COL = [["st", "Status"], ["ultg", "Lokasi"], ["alat", "Alat"], ["sisa", "Sisa lifetime"], ["habis", "Tanggal habis"], ["life", "Catatan di sheet"], ["kondisi", "Kondisi alat"]];
  function tabel() {
    const b = saring("st"), opt = (v, l, c) => `<option value="${esc(v)}"${v === c ? " selected" : ""}>${esc(l)}</option>`;
    $("#soSt").innerHTML = [["", "Semua"], ["habis", "Expired"], ["segera", "Segera habis"], ["aktif", "Aktif"], ["nol", "Tanpa sensor"], ["rusak", "Rusak / anomali"]].map(([v, l]) => `<button type="button" class="ab-chip${S.st === v ? " on" : ""}" data-chip="${v}" aria-pressed="${S.st === v}"><span>${l}</span><em>${b.filter(a => cocok(a, v)).length}</em></button>`).join("");
    $("#soUptSel").innerHTML = opt("", "Semua UPT", S.upt) + [...new Set(D.alat.map(a => a.upt))].sort().map(u => opt(u, u, S.upt)).join("");
    $("#soUltgSel").innerHTML = opt("", "Semua ULTG", S.ultg) + [...new Set(D.alat.filter(a => !S.upt || a.upt === S.upt).map(a => a.ultg))].sort().map(u => opt(u, u, S.ultg)).join("");
    $("#soMerkSel").innerHTML = opt("", "Semua merk", S.merk) + [...new Set(D.alat.map(a => a.merk))].sort().map(u => opt(u, u, S.merk)).join("");
    const { k, dir } = S.sort, val = a => k === "sisa" || k === "st" || k === "habis" ? sisa(a) : k === "life" ? a.life : k === "alat" ? a.merk + a.tipe : k === "ultg" ? a.upt + a.ultg : a.kondisi.toUpperCase();
    const L = saring().sort((a, b) => { const x = val(a), y = val(b); if (x === null || y === null) return (x === null) - (y === null); return (typeof x === "number" ? x - y : x.localeCompare(y)) * dir || a.ultg.localeCompare(b.ultg); });
    $("#soHead").innerHTML = `<tr>${COL.map(([c, l]) => `<th aria-sort="${k === c ? (dir > 0 ? "ascending" : "descending") : "none"}"><button type="button" data-sort="${c}">${l}${k === c ? (dir < 0 ? " ▾" : " ▴") : ""}</button></th>`).join("")}</tr>`;
    $("#soRows").innerHTML = L.map(a => `<tr data-alat="${a.i}" tabindex="0"><td>${badge(a)}</td><td><b>${esc(a.ultg)}</b><div class="muted sm">${esc(a.upt)}</div></td><td><b>${esc(a.merk)}</b> ${esc(a.tipe)}<div class="muted sm">SN ${esc(a.sn || "—")}${a.id ? ` · ${esc(a.id)}` : ""}${a.baru ? ` · ${esc(cap(a.baru))}` : ""}</div></td>
      <td><b>${tSisa(a)}</b></td><td class="sm">${tHabis(a)}</td><td class="sm">${a.life === null ? "—" : `${fmt(a.life)} hari`}${a.stSheet ? `<div class="muted">${esc(cap(a.stSheet))} per ${fmtTanggal(D.acuan)}</div>` : ""}</td><td class="sm">${rusak(a) ? `<span class="badge bad">Rusak</span>` : esc(cap(a.kondisi) || "—")}${a.anom ? `<div class="so-an">${esc(a.anom.replace(/\s+/g, " ").slice(0, 70))}${a.anom.length > 70 ? "…" : ""}</div>` : ""}</td></tr>`).join("");
    $("#soReset").disabled = !(S.st || S.upt || S.ultg || S.merk || S.q.trim());
    $("#soEmpty").hidden = L.length > 0; $("#soShown").innerHTML = `Menampilkan <b>${L.length}</b> dari ${D.alat.length} alat`;
  }
  function render() { kepala(); kpi(); lifetime(); kesiapan(); jadwal(); tumpuk("#soUpt", "upt", U); tumpuk("#soMerk", "merk", v => v); tabel(); if (typeof setUpdated === "function" && location.hash === "#so2") setUpdated("so2"); }

  /* ---------- Rincian ---------- */
  function rinci(i) {
    const a = D.alat[i]; if (!a) return;
    const dd = (l, v, w) => `<div${w ? ' class="wide"' : ""}><dt>${l}</dt><dd class="${v ? "pre" : "nil"}">${v || "—"}</dd></div>`;
    const ins = a.id && window.INSPEKSI_ALAT ? (() => { const k = INSPEKSI_ALAT.alat.findIndex(x => x.id === a.id); return k < 0 ? null : INSPEKSI_ALAT.periksa.filter(p => p[0] === k).sort((x, y) => y[1].localeCompare(x[1])); })() : null;
    const an = a.id && window.ANOMALI_ALAT_UJI ? ANOMALI_ALAT_UJI.rows.filter(r => r.id === a.id).sort((x, y) => y.tgl.localeCompare(x.tgl)) : [];
    $("#soDlgT").textContent = `${a.merk} ${a.tipe}`; $("#soDlgS").innerHTML = `${esc(a.ultg)} · ${esc(a.upt)} ${badge(a)}`;
    $("#soDlgB").innerHTML = `<section class="dsec"><h4>Sensor SO2</h4><dl class="dgrid">${dd("Sisa lifetime", tSisa(a))}${dd("Tanggal habis", tHabis(a))}${dd(`Lifetime di sheet per ${fmtTanggal(D.acuan)}`, a.life === null ? "" : `${fmt(a.life)} hari`)}${dd("Status di sheet", esc(a.stSheet))}${dd("Kalibrasi terakhir", esc(a.kal))}${dd("Tanggal kadaluarsa kalibrasi", esc(a.kadal))}</dl></section>
      <section class="dsec"><h4>Identitas alat</h4><dl class="dgrid">${dd("ID alat", esc(a.id || a.baru))}${dd("Nama alat", esc(a.nama))}${dd("Serial number", esc(a.sn))}${dd("Kondisi", esc(a.kondisi))}${dd("No. kontrak", esc(a.kontrak))}${dd("Anomali", esc(a.anom), 1)}${dd("Keterangan", esc(a.ket), 1)}</dl></section>
      ${ins ? `<section class="dsec"><h4>Pemeriksaan rutin <small>menu Inspeksi Alat</small></h4><p class="sm">${ins.length ? `${ins.length} kali diperiksa, terakhir ${fmtTanggal(ins[0][1])}. Fungsi: ${esc(ins[0][4] || "tidak diisi")}.` : "Belum pernah diperiksa."}</p></section>` : ""}
      ${an.length ? `<section class="dsec"><h4>Laporan anomali <small>menu Anomali Alat Uji</small></h4><ul class="so-lap">${an.map(r => `<li><span>${fmtTanggal(r.tgl)}</span><b>${esc(r.anomali || "—")}</b><span class="badge info">${esc(r.status || "—")}</span></li>`).join("")}</ul></section>` : ""}`;
    $("#soDlg").showModal();
  }

  /* ---------- Interaksi ---------- */
  sec.addEventListener("click", e => {
    const g = s => e.target.closest(s); let x;
    if (x = g("[data-mode]")) { S.mode = x.dataset.mode; render(); }
    else if (x = g("[data-chip]")) { S.st = x.dataset.chip; render(); }
    else if (x = g("[data-st]")) { S.st = S.st === x.dataset.st ? "" : x.dataset.st; render(); }
    else if (x = g("[data-upt]")) { S.upt = S.upt === x.dataset.upt ? "" : x.dataset.upt; S.ultg = ""; render(); }
    else if (x = g("[data-merk]")) { S.merk = S.merk === x.dataset.merk ? "" : x.dataset.merk; render(); }
    else if (x = g("[data-ultg]")) { Object.assign(S, { ultg: x.dataset.ultg, q: "", st: "", upt: "", merk: "" }); $("#soQ").value = ""; render(); $("#soFilter").scrollIntoView({ behavior: "smooth", block: "center" }); }
    else if (x = g("[data-sort]")) { const k = x.dataset.sort; S.sort = { k, dir: S.sort.k === k ? -S.sort.dir : 1 }; tabel(); $(`#soHead [data-sort="${k}"]`).focus(); }
    else if (g("#soInfoX")) { store("fashar-so2-info", tandaInfo); $("#soInfo").innerHTML = ""; }
    else if (g("#soReset")) { Object.assign(S, { st: "", upt: "", ultg: "", merk: "", q: "" }); $("#soQ").value = ""; render(); }
    else if (g("#soReload")) muat(true);
    else if (x = g("[data-alat]")) rinci(+x.dataset.alat);
  });
  sec.addEventListener("keydown", e => { const x = e.target; if ((e.key === "Enter" || e.key === " ") && x.matches("tr[data-alat], .kpi[data-st], li[role=button]")) { e.preventDefault(); x.click(); } });
  $("#soUptSel").addEventListener("change", e => { S.upt = e.target.value; S.ultg = ""; render(); });
  $("#soUltgSel").addEventListener("change", e => { S.ultg = e.target.value; render(); });
  $("#soMerkSel").addEventListener("change", e => { S.merk = e.target.value; render(); });
  $("#soQ").addEventListener("input", e => { S.q = e.target.value; lifetime(); tumpuk("#soUpt", "upt", U); tumpuk("#soMerk", "merk", v => v); tabel(); });
  $("#soDlg").addEventListener("click", e => { if (e.target === e.currentTarget || e.target.closest("[data-tutup]")) e.currentTarget.close(); });

  /* ---------- Muat data ---------- */
  let sibuk = false;
  async function muat(beri) {
    if (!SHEET || sibuk) return; sibuk = true; $("#soReload").disabled = true;
    try {
      const r = await fetch(`https://docs.google.com/spreadsheets/d/${SHEET}/export?format=csv&gid=0`, { cache: "no-store", credentials: "omit" });
      if (!r.ok) throw new Error("Spreadsheet tidak dapat dibaca. Pastikan aksesnya Anyone with the link – Viewer.");
      D = urai(csv(await r.text())); SYNC = { live: true, at: new Date(), err: "" }; if (beri) toast("Data sensor SO2 diperbarui");
    } catch (e) { SYNC.err = /fetch|network|load failed/i.test(String(e.message)) ? "Tidak dapat terhubung ke Google Sheets. Data terakhir yang berhasil dimuat tetap ditampilkan." : String(e.message || e); if (beri) toast(SYNC.err); }
    sibuk = false; $("#soReload").disabled = false; render();
  }
  try { D = urai((window.SENSOR_SO2 || {}).tabel || []); render(); } catch (e) { SYNC.err = String(e.message || e); if (!SHEET) sec.innerHTML = `<div class="card"><div class="card-body empty">${esc(SYNC.err)}</div></div>`; }
  window.PAGE_UPDATED = window.PAGE_UPDATED || {};
  window.PAGE_UPDATED.so2 = () => D.acuan ? { label: `Data per ${fmtTanggal(D.acuan)}`, title: "Tanggal acuan kolom LIFETIME di sheet DATA" } : null;
  window.SO2_SUMMARY = () => { const n = s => D.alat.filter(a => a.life !== null && (s ? beda(a.habis, hariIni()) > 0 : beda(a.habis, hariIni()) <= 0)).length; return { n: D.alat.length, aktif: n(true), habis: n(false), live: SYNC.live }; };
  if (location.hash === "#so2") setUpdated("so2");
  if (SHEET) { muat(); setInterval(() => { if (!document.hidden && location.hash === "#so2") muat(); }, 60000); addEventListener("hashchange", () => { if (location.hash === "#so2") muat(); }); }
})();
