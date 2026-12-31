/* =========================================================
   KONDISI ASET (AHI) DI MENU TRAFO MOBILE
   Data: data/trafo-mobile-ahi.js (tools/xlsx_ahi_to_js.py) dari export "Monitoring AHI Per Jenis Asset", bay TRF MOBILE.
   Power Transformer -> MOBILE POWER TRANSFORMER, Cubicle -> MOBILE CUBICLE, jenis lain -> MOBILE SWITCHGEAR.
   Aset dicocokkan ke database Trafo Mobile lewat kategori komponen + gardu induk. Dipanggil dari app.js.
   ========================================================= */
const TAHI = (() => {
  const DOC = window.TRAFO_AHI || { jenis: [], aset: [] };
  const KAT = [["MOBILE POWER TRANSFORMER", "Power Transformer"], ["MOBILE SWITCHGEAR", "selain Power Transformer dan Cubicle"], ["MOBILE CUBICLE", "Cubicle"]];
  const lvl = v => +(String(v || "").match(/^\s*([1-5])/) || [])[1] || 0;
  const tone = v => ["muted", "ok", "ok", "warn", "bad", "bad"][lvl(v)];
  const badge = (v, pre = "") => `<span class="badge ${tone(v)}">${esc(pre)}${esc(v || "Belum dinilai")}</span>`;
  const last = a => a.uji.map(u => u.tgl).filter(Boolean).sort().pop() || "";
  const usia = d => { const n = Math.round((new Date(DOC.per + "T00:00:00") - new Date(d + "T00:00:00")) / 864e5); return !(n >= 0) ? "" : n < 60 ? `${n} hari` : n < 730 ? `${Math.floor(n / 30.44)} bulan` : `${(n / 365.25).toFixed(1).replace(".", ",")} tahun`; };
  const lama = d => d && (new Date(DOC.per) - new Date(d)) / 864e5 > 365;
  const cocok = (a, r) => tdbName(r.komponen) === a.komponen && giSame(a.gi, r.gi);
  const of = r => DOC.aset.filter(a => cocok(a, r));
  const worst = L => L.slice().sort((a, b) => lvl(b.ahi) - lvl(a.ahi))[0];
  const NAMA = { ACETYLENE: "Asetilena (C₂H₂)", "CARBON DIOXYDE": "Karbon dioksida (CO₂)", "CARBON MONOXYDE": "Karbon monoksida (CO)", ETHANE: "Etana (C₂H₆)", ETHYLENE: "Etilena (C₂H₄)", HYDROGEN: "Hidrogen (H₂)", METHANE: "Metana (CH₄)", NYTROGEN: "Nitrogen (N₂)", OXYGEN: "Oksigen (O₂)", TDCG: "TDCG (total gas mudah terbakar)" };
  const turunan = n => /^(R\d |Pentagon |Persentase |Ratio )/i.test(n);

  /* ---------- Bagian ringkasan di halaman ---------- */
  function render() {
    const el = $("#tdbAhi"); if (!el) return;
    $("#tdbAhiSub").textContent = DOC.per ? `Asset Health Index dan hasil uji terakhir · data export ${fmtTanggal(DOC.per)}` : "Asset Health Index dan hasil uji terakhir";
    el.innerHTML = KAT.map(([k, ket]) => {
      const A = DOC.aset.filter(a => a.komponen === k).sort((a, b) => lvl(b.ahi) - lvl(a.ahi) || a.gi.localeCompare(b.gi));
      const J = DOC.jenis.filter(j => j.komponen === k);
      const tanpa = J.length ? TDB.rows.filter(r => tdbName(r.komponen) === k && !tdbOutside(r) && !of(r).length) : [];
      return `<div class="card tahi-card"><div class="card-head"><div><h3>${k}</h3><p>${J.length ? `${A.length} aset · ${esc(J.map(j => j.jenis).join(", "))}` : `Jenis aset: ${ket}`}</p></div></div><div class="card-body">
        ${A.map(a => { const i = TDB.rows.findIndex(r => cocok(a, r)), t = last(a);
          return `<button type="button" class="tahi-item ${tone(a.ahi)}" ${i < 0 ? "disabled" : `data-ahi="${i}"`}>
            <span class="tahi-h"><b>${esc(a.gi)}</b>${badge(a.ahi)}</span>
            <small>${k === "MOBILE POWER TRANSFORMER" ? "" : `<b>${esc(a.jenis)}</b> · `}${esc([a.merk, a.tipe].filter(Boolean).join(" ") || "—")} · ${esc(a.upt)}</small>
            ${a.uji.map(u => `<span class="tahi-u"><span>${esc(u.nama)}<small class="${lama(u.tgl) ? "old" : ""}">${u.tgl ? `${esc(fmtTanggal(u.tgl))} · ${usia(u.tgl)} lalu` : "tanggal tidak tercatat"}</small></span>${u.hi ? badge(u.hi) : ""}</span>`).join("")}
            ${i < 0 ? `<small class="old">Belum ada komponen yang cocok di database Trafo Mobile</small>` : `<small class="tahi-go">Lihat hasil uji →</small>`}</button>`; }).join("")}
        ${!J.length ? `<p class="tahi-nil"><b>Data belum tersedia.</b> Export yang dimuat belum berisi jenis aset ini.</p>` : !A.length ? `<p class="tahi-nil">Tidak ada aset dengan bay TRF MOBILE pada export.</p>` : ""}
        ${tanpa.length ? `<p class="tahi-nil"><b>Tidak ada di export (bay TRF MOBILE):</b> ${tanpa.map(r => `${esc(r.gi)} (${esc(tdbSt(r.status).label)})`).join(", ")}</p>` : ""}
      </div></div>`;
    }).join("");
  }
  document.addEventListener("click", e => { const b = e.target.closest("[data-ahi]"); if (!b) return; tdbOpenDetail(+b.dataset.ahi); const s = $("#tahiSec"); if (s) s.scrollIntoView({ block: "start" }); });

  /* ---------- Badge di tabel & bagian di pop-up Detail ---------- */
  const chip = r => { const L = of(r); return L.length ? `<div class="tahi-chip">${badge(worst(L).ahi, "AHI ")}</div>` : ""; };
  const dl = P => tdbDl(P.map(([n, v]) => [esc(NAMA[n] || n), v]));
  function detail(r) {
    const L = of(r); if (!L.length) return "";
    const kembar = TDB.rows.filter(x => cocok(L[0], x)).length > 1;
    return `<section class="dsec" id="tahiSec"><h4>${icon("pulse", "ic xs")}Kondisi &amp; hasil inspeksi (AHI)</h4>
      ${kembar ? `<p class="muted sm">Ada lebih dari satu komponen sejenis di gardu induk ini; export tidak memuat serial number untuk membedakannya.</p>` : ""}
      ${L.map(a => `<div class="tahi-det"><div class="tahi-h"><b>${esc(a.jenis)}${a.fasa ? ` · fasa ${esc(a.fasa)}` : ""}</b>${badge(a.ahi, "AHI ")}</div>
        ${tdbDl([["Merk", a.merk], ["Tipe", a.tipe], ["Techidentno", a.tid], ["Status", a.status], ["Gardu induk", a.gi], ["Bay", a.bay], ["ULTG", a.ultg], ["Penempatan", a.penempatan]])}
        ${a.uji.map(u => { const P = u.p.filter(p => !turunan(p[0])), T = u.p.filter(p => turunan(p[0]));
          return `<div class="tahi-grp"><div class="tahi-h"><b>${esc(u.nama)}</b>${u.hi ? badge(u.hi) : ""}</div><p class="muted sm${lama(u.tgl) ? " old" : ""}">${u.tgl ? `Inspeksi terakhir ${esc(fmtTanggal(u.tgl))} (${usia(u.tgl)} lalu)` : "Tanggal inspeksi tidak tercatat"}</p>
            ${P.length ? dl(P) : ""}${T.length ? `<details class="tdb-field"><summary>Rasio &amp; persentase gas (${T.length})</summary>${dl(T)}</details>` : ""}</div>`; }).join("")}
        ${a.kosong.length ? `<details class="tdb-field"><summary>Pengujian yang belum ada datanya (${a.kosong.length})</summary><p>${a.kosong.map(esc).join(", ")}</p></details>` : ""}</div>`).join("")}
      <p class="muted sm">Sumber: export Monitoring AHI Per Jenis Asset, ${esc(fmtTanggal(DOC.per))}. Skala AHI 1 (Very Good) sampai 5 (Critical).</p></section>`;
  }
  return { render, chip, detail };
})();
