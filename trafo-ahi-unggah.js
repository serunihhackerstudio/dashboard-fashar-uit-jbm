/* =========================================================
   UNGGAH DATA AHI (menu Trafo Mobile)
   Export "Monitoring AHI" (.xlsx / .xlsx.xls) dibaca bertahap di browser, hanya bay TRF MOBILE 150/20KV yang diambil,
   ditampilkan perbandingannya dengan data sekarang, lalu disimpan ke Google Sheets lewat Apps Script (GET ahi, POST ahi_set).
   Aturan pembacaan & kategori harus sama dengan tools/xlsx_ahi_to_js.py.
   ========================================================= */
(function () {
  const btn = $("#ahiUpBtn"), inp = $("#ahiUpFile");
  if (!btn || typeof TAHI === "undefined") return;
  const API = TDB_API;
  const LAMA = "Apps Script belum mendukung unggah AHI. Tempel Code.gs terbaru, lalu Deploy → Manage deployments → Edit → New version.";
  const BLN = "januari februari maret april mei juni juli agustus september oktober november desember".split(" ");
  const KOL = { tid: "Techidentno", jenis: "Jenis Aset", merk: "Merk", sn: "Serial ID", fasa: "Phasa", status: "Status Asset", fungsi: "Fungsi", tipe: "Tipe Aset", kv: "Tegangan", buat: "Tahun Buat", ops: "Tahun Operasi",
    upt: "Unit Pelaksana", ultg: "Ultg", gi: "Gardu Induk", bay: "Bay", tempat: "Penempatan", ahi: "AHI", pemicu: "Parameter Pemicu", mutu: "Kualitas Data" };
  const S = { doc: null, file: null, busy: false };

  /* ---------- Pembaca .xlsx bertahap ---------- */
  const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
  const unxml = s => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (m, h, d, n) => h ? String.fromCodePoint(parseInt(h, 16)) : d ? String.fromCodePoint(+d) : ENT[n] || m);
  const teks = x => unxml([...x.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "").matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)].map(m => m[1] || "").join(""));
  const txt = v => { const s = String(v == null ? "" : v).replace(/\s+/g, " ").trim().replace(/^(-?\d+)\.0$/, "$1"); return ["-", "—", "NO DATA", "NA"].includes(s.toUpperCase()) ? "" : s; };
  const kategori = j => /power transformer/i.test(j) ? "MOBILE POWER TRANSFORMER" : /cubicle|kubikel/i.test(j) ? "MOBILE CUBICLE" : "MOBILE SWITCHGEAR";
  async function zipDaftar(file) {
    const buf = new DataView(await file.slice(Math.max(0, file.size - 66000)).arrayBuffer());
    let p = buf.byteLength - 22; while (p >= 0 && buf.getUint32(p, true) !== 0x06054b50) p--;
    if (p < 0) throw new Error("File ini bukan export Excel (.xlsx) yang dapat dibaca. Unduh ulang export Monitoring AHI, atau simpan ulang sebagai .xlsx.");
    const n = buf.getUint16(p + 10, true), size = buf.getUint32(p + 12, true), off = buf.getUint32(p + 16, true);
    const cd = new DataView(await file.slice(off, off + size).arrayBuffer()), out = new Map(), dec = new TextDecoder();
    for (let i = 0, o = 0; i < n && o + 46 <= cd.byteLength; i++) {
      const nl = cd.getUint16(o + 28, true), xl = cd.getUint16(o + 30, true), cl = cd.getUint16(o + 32, true);
      out.set(dec.decode(new Uint8Array(cd.buffer, o + 46, nl)), { method: cd.getUint16(o + 10, true), csize: cd.getUint32(o + 20, true), size: cd.getUint32(o + 24, true), at: cd.getUint32(o + 42, true) });
      o += 46 + nl + xl + cl;
    }
    return out;
  }
  async function zipBuka(file, e) {
    const h = new DataView(await file.slice(e.at, e.at + 30).arrayBuffer()), s = e.at + 30 + h.getUint16(26, true) + h.getUint16(28, true);
    const st = file.slice(s, s + e.csize).stream();
    return e.method === 0 ? st : st.pipeThrough(new DecompressionStream("deflate-raw"));
  }
  const kolom = r => { let n = 0; for (const c of r) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };
  async function baca(file, progres) {
    if (!window.DecompressionStream) throw new Error("Browser ini terlalu lama untuk membaca file. Gunakan Chrome atau Edge versi terbaru.");
    const zip = await zipDaftar(file), nama = [...zip.keys()].filter(k => /^xl\/worksheets\/[^/]+\.xml$/.test(k)).sort((a, b) => a.localeCompare(b, "en", { numeric: true }))[0];
    if (!nama) throw new Error("Sheet tidak ditemukan di dalam file.");
    progres(2);
    const SS = [], ssE = zip.get("xl/sharedStrings.xml");
    if (ssE) for (const m of (await new Response(await zipBuka(file, ssE)).text()).matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)) SS.push(m[1] || "");
    const nilai = (at, isi) => { const t = (at.match(/\bt="(\w+)"/) || [])[1]; if (t === "inlineStr") return teks(isi || ""); const v = ((isi || "").match(/<v[^>]*>([\s\S]*?)<\/v>/) || [])[1]; return v == null ? "" : t === "s" ? teks(SS[+v] || "") : unxml(v); };
    let head = null, per = "", total = 0; const aset = [], seen = new Set();
    const baris = x => {
      const r = {}; // kolom -> [atribut, isi]; nilai baru diambil bila perlu agar cepat
      for (const m of x.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) { const ref = m[1].match(/\br="([A-Z]+)\d+"/); if (ref) r[kolom(ref[1])] = [m[1], m[2]]; }
      const g = j => r[j] ? txt(nilai(r[j][0], r[j][1])) : "";
      if (!head) {
        const v = Object.keys(r).map(j => [+j, g(j)]);
        v.forEach(([, c]) => { const m = c.match(/(\d{1,2}) ([A-Za-z]+) (\d{4})/), b = m ? BLN.indexOf(m[2].toLowerCase()) + 1 : 0; if (b && !per) per = `${m[3]}-${String(b).padStart(2, "0")}-${m[1].padStart(2, "0")}`; });
        const H = new Map(v.filter(c => c[1]).map(([j, c]) => [c, j]));
        if (H.has("Jenis Asset") && H.has("Bay")) throw new Error("Ini export \"Monitoring AHI Per Jenis Asset\" yang hanya berisi satu jenis aset. Gunakan export Monitoring AHI yang memuat semua jenis aset.");
        if (H.has("Jenis Aset") && H.has("Bay")) {
          const kurang = Object.values(KOL).filter(k => !H.has(k)); if (kurang.length) throw new Error("Kolom tidak ditemukan: " + kurang.join(", "));
          head = H;
        }
        return;
      }
      total++;
      if (!/^TRF MOBILE 150\/20 ?KV/i.test(g(head.get("Bay")))) return;
      const a = { komponen: "" }; Object.entries(KOL).forEach(([k, c]) => { a[k] = g(head.get(c)); }); a.komponen = kategori(a.jenis);
      const key = JSON.stringify(a); if (!seen.has(key)) { seen.add(key); aset.push(a); }
    };
    const e = zip.get(nama), rd = (await zipBuka(file, e)).pipeThrough(new TextDecoderStream()).getReader();
    let buf = "", done = 0, jeda = performance.now();
    for (;;) {
      const { value, done: habis } = await rd.read(); if (habis) break;
      buf += value; done += value.length;
      let i, s = 0; while ((i = buf.indexOf("</row>", s)) >= 0) { baris(buf.slice(s, i)); s = i + 6; }
      if (s) buf = buf.slice(s);
      if (performance.now() - jeda > 60) { progres(Math.min(99, 5 + done / e.size * 94)); await new Promise(r => setTimeout(r)); jeda = performance.now(); }
    }
    if (!head) throw new Error("Tabel Monitoring AHI tidak ditemukan di file ini (kolom Jenis Aset dan Bay).");
    if (!aset.length) throw new Error(`File terbaca (${fmt(total)} aset), tetapi tidak ada bay TRF MOBILE 150/20KV.`);
    return { per, source: file.name, total, aset };
  }

  /* ---------- Bandingkan dengan data sekarang ---------- */
  function banding(baru, lama) {
    const peta = L => { const m = new Map(), n = {}; L.forEach(a => { const k = a.tid + "|" + a.jenis; n[k] = (n[k] || 0) + 1; m.set(k + "|" + n[k], a); }); return m; };
    const B = peta(baru), L = peta(lama), o = { tambah: [], hilang: [], naik: [], turun: [], nilai: [] }, lv = a => +(a.ahi.match(/^[1-5]/) || [0])[0];
    B.forEach((a, k) => { const x = L.get(k); if (!x) return o.tambah.push([a]); if (lv(a) === lv(x)) return; (!lv(a) || !lv(x) ? o.nilai : lv(a) > lv(x) ? o.turun : o.naik).push([a, x]); });
    L.forEach((a, k) => { if (!B.has(k)) o.hilang.push([a]); });
    return o;
  }

  /* ---------- Dialog ---------- */
  document.body.insertAdjacentHTML("beforeend", `<dialog class="modal" id="ahiUpDlg" aria-labelledby="ahiUpTitle"><form class="modal-wrap" id="ahiUpForm" novalidate>
   <header class="modal-head"><div><h3 id="ahiUpTitle">Unggah data AHI</h3><p>Periksa ringkasannya sebelum disimpan</p></div><button class="icon-btn" type="button" data-ahitutup aria-label="Tutup"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></header>
   <div class="modal-body" id="ahiUpBody"></div>
   <footer class="modal-foot"><div class="fld token"><span>Kode akses edit</span><input type="password" id="ahi_token" autocomplete="new-password" placeholder="Kode dari admin" aria-label="Kode akses edit"></div><p class="form-err" id="ahiUpErr" role="alert" hidden></p>
    <div class="modal-btns"><button class="btn ghost" type="button" data-ahitutup>Batal</button><button class="btn primary" type="submit" id="ahiUpSave">Simpan ke Google Sheets</button></div></footer></form></dialog>`);
  const dlg = $("#ahiUpDlg"), err = m => { $("#ahiUpErr").textContent = m || ""; $("#ahiUpErr").hidden = !m; };
  const daftar = (judul, L, f, buka) => L.length ? `<details class="tdb-field"${buka ? " open" : ""}><summary>${judul} (${L.length})</summary><ul class="ahi-diff">${L.slice(0, 50).map(x => `<li><b>${esc(x[0].jenis)}</b> ${esc(x[0].sn || x[0].tid)} · ${esc(x[0].gi)}${f ? ` <span>${f(x)}</span>` : ""}</li>`).join("")}${L.length > 50 ? `<li>dan ${L.length - 50} lainnya</li>` : ""}</ul></details>` : "";
  function tinjau() {
    const d = S.doc, now = TAHI.data(), o = banding(d.aset, now.aset || []), n = k => d.aset.filter(a => a.komponen === k).length, ubah = x => `${esc(x[1].ahi || "Belum dinilai")} → ${esc(x[0].ahi || "Belum dinilai")}`;
    const sama = !Object.values(o).some(x => x.length);
    $("#ahiUpBody").innerHTML = `<dl class="cui-up-sum">${[["Nama file", d.source], ["Tanggal export", d.per ? fmtTanggal(d.per) : "tidak tercatat"], ["Aset di file", fmt(d.total)], ["Aset trafo mobile", fmt(d.aset.length)],
      ["Mobile Power Transformer", n("MOBILE POWER TRANSFORMER")], ["Mobile Switchgear", n("MOBILE SWITCHGEAR")], ["Mobile Cubicle", n("MOBILE CUBICLE")]].map(([l, v]) => `<div><dt>${l}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
      ${d.per && now.per && d.per < now.per ? `<div class="callout warn">Export ini (${esc(fmtTanggal(d.per))}) lebih lama daripada data yang sedang tampil (${esc(fmtTanggal(now.per))}).</div>` : ""}
      ${o.hilang.length ? `<div class="callout warn">${o.hilang.length} aset yang sekarang tampil tidak ada di file ini dan akan hilang setelah disimpan. Pastikan export memuat semua UPT dan semua jenis aset.</div>` : ""}
      ${sama ? `<p class="ahi-sama">Nilai AHI dan daftar aset sama dengan data yang sedang tampil.</p>` : daftar("AHI memburuk", o.turun, ubah, true) + daftar("AHI membaik", o.naik, ubah, true) + daftar("Penilaian baru atau dihapus", o.nilai, ubah) + daftar("Aset baru", o.tambah) + daftar("Aset hilang", o.hilang)}
      <p class="muted sm">Data ini menggantikan isi sheet <b>TRAFO MOBILE AHI (NEW)</b>. Versi sebelumnya tetap ada di riwayat versi Google Sheets.</p>`;
    err(""); $("#ahi_token").value = tokenGet(); dlg.showModal();
  }
  const tutup = () => { if (!S.busy) dlg.close(); };
  dlg.addEventListener("click", e => { if (e.target.closest("[data-ahitutup]")) tutup(); });
  dlg.addEventListener("cancel", e => { if (S.busy) e.preventDefault(); });
  btn.addEventListener("click", () => inp.click());
  inp.addEventListener("change", async () => {
    const f = inp.files[0]; inp.value = ""; if (!f) return;
    const t = $("#ahiUpTxt"), asal = t.textContent; btn.disabled = true; t.textContent = "Membaca file…";
    try { S.doc = await baca(f, p => { t.textContent = `Membaca file… ${Math.round(p)}%`; }); tinjau(); }
    catch (e) { toast(String(e.message || e)); }
    finally { btn.disabled = false; t.textContent = asal; }
  });
  $("#ahiUpForm").addEventListener("submit", async e => {
    e.preventDefault(); if (S.busy) return;
    const token = $("#ahi_token").value.trim(); if (!token) { err("Masukkan kode akses edit."); return $("#ahi_token").focus(); }
    const b = $("#ahiUpSave"); S.busy = true; b.disabled = true; b.textContent = "Menyimpan…"; err("");
    try {
      const { per, source, aset } = S.doc;
      const j = await (await fetch(API, { method: "POST", body: JSON.stringify({ token, action: "ahi_set", per, source, aset }) })).json();
      if (!j.ok) { if (j.code === "auth") { tokenForget(true); throw new Error("Kode akses edit salah."); } throw new Error(/Aksi tidak dikenal/i.test(j.error || "") ? LAMA : (j.error || "Gagal menyimpan ke Google Sheets.")); }
      tokenSave(token); TAHI.set(j, true); renderTrafoDb(); if (j.updated) tdbMarkUpdated(j.updated);
      dlg.close(); toast(`${fmt(j.aset.length)} aset AHI tersimpan di Google Sheets`);
    } catch (x) { err(/failed to fetch|networkerror|load failed/i.test(String(x.message)) ? "Gagal terhubung ke Apps Script. Periksa koneksi lalu coba lagi." : String(x.message || x)); }
    finally { S.busy = false; b.disabled = false; b.textContent = "Simpan ke Google Sheets"; }
  });

  /* ---------- Muat data tersimpan ---------- */
  if (!API) { btn.hidden = true; return; }
  fetch(`${API}?action=ahi`, { cache: "no-store" }).then(r => r.json()).then(j => { if (j.ok && j.kind === "ahi" && (j.aset || []).length) { TAHI.set(j, true); renderTrafoDb(); } }).catch(() => { /* tetap memakai data bawaan */ });
})();
