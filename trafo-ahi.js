/* =========================================================
   INSPEKSI ASET / MTU (AHI) DI MENU TRAFO MOBILE
   Data: data/trafo-mobile-ahi.js (tools/xlsx_ahi_to_js.py) dari export "Monitoring AHI", bay TRF MOBILE 150/20KV.
   (Mobile) Power Transformer -> MOBILE POWER TRANSFORMER, Cubicle -> MOBILE CUBICLE, jenis lain -> MOBILE SWITCHGEAR.
   Dihubungkan ke database Trafo Mobile lewat kategori komponen + nama gardu induk. Dipanggil dari app.js.
   ========================================================= */
const TAHI = (() => {
  let DOC = window.TRAFO_AHI || { aset: [] }, A = DOC.aset, LIVE = false; // diganti data Google Sheets bila sudah pernah diunggah (trafo-ahi-unggah.js)
  const set = (d, live) => { DOC = { per: d.per, source: d.source, aset: d.aset }; A = DOC.aset; LIVE = !!live; if (S.gi && !A.some(a => a.gi === S.gi)) S.gi = ""; S.page = 1; };
  const KAT = ["MOBILE POWER TRANSFORMER", "MOBILE SWITCHGEAR", "MOBILE CUBICLE"], PER = 10;
  const NAMA = { "Circuit Breaker": "PMT", "Disconnecting Switch": "PMS", "Current Transformer": "CT", "Potential Transformer": "PT/CVT", "Lightning Arrester": "LA", "Neutral Grounding Resistance": "NGR" };
  const jenis = j => NAMA[j] ? `${j} (${NAMA[j]})` : j;
  const LV = [["Belum dinilai", "var(--border)", "muted"], ["1 - Very Good", "var(--ok)", "ok"], ["2 - Good", "color-mix(in srgb,var(--ok) 60%,var(--surface))", "ok"], ["3 - Fair", "var(--p2)", "warn"], ["4 - Poor", "var(--p1)", "bad"], ["5 - Critical", "color-mix(in srgb,var(--p1) 70%,#000)", "bad"]];
  const lvl = a => +(String(a.ahi).match(/^\s*([1-5])/) || [])[1] || 0;
  const badge = (l, pre = "") => `<span class="badge ${LV[l][2]}">${pre}${LV[l][0]}</span>`;
  const max = L => Math.max(0, ...L.map(lvl));
  const nm = g => giParts(g).name;
  const cocok = (a, r) => tdbName(r.komponen) === a.komponen && nm(a.gi) === nm(r.gi);
  const of = r => A.filter(a => cocok(a, r));
  const idx = a => TDB.rows.findIndex(r => cocok(a, r));
  const kembar = a => A.filter(x => x !== a && x.sn && x.sn === a.sn && x.komponen === a.komponen && x.gi === a.gi);
  const urut = L => L.slice().sort((a, b) => KAT.indexOf(a.komponen) - KAT.indexOf(b.komponen) || lvl(b) - lvl(a) || a.gi.localeCompare(b.gi) || a.jenis.localeCompare(b.jenis) || a.fasa.localeCompare(b.fasa));
  const S = { kat: "", gi: "", st: "", q: "", page: 1, all: false };

  const bar = L => `<span class="tahi-bar">${[5, 4, 3, 2, 1, 0].map(l => { const n = L.filter(a => lvl(a) === l).length; return n ? `<i style="flex:${n};background:${LV[l][1]}" title="${LV[l][0]}: ${n}"></i>` : ""; }).join("")}</span>`;
  const leg = L => `<span class="tahi-leg">${[5, 4, 3, 2, 1, 0].map(l => { const n = L.filter(a => lvl(a) === l).length; return n ? `<span><i style="background:${LV[l][1]}"></i>${LV[l][0]} <b>${n}</b></span>` : ""; }).join("")}</span>`;

  function filtered() {
    const q = S.q.trim().toLowerCase();
    return urut(A.filter(a => (!S.kat || a.komponen === S.kat) && (!S.gi || a.gi === S.gi)
      && (!S.st || (S.st === "db" ? idx(a) >= 0 : S.st === "nodb" ? idx(a) < 0 : S.st === "nilai" ? lvl(a) > 0 : lvl(a) === 0))
      && (!q || [a.jenis, NAMA[a.jenis], a.merk, a.tipe, a.sn, a.tid, a.gi, a.upt, a.ultg, a.tempat, a.fungsi].join(" ").toLowerCase().includes(q))));
  }
  const sel = (id, label, cur, opts) => `<select id="${id}" aria-label="${label}">${opts.map(([v, l]) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(l)}</option>`).join("")}</select>`;

  function render() {
    const el = $("#tdbAhi"); if (!el || !A.length) return;
    $("#tdbAhiSub").textContent = `Komponen pada bay TRF MOBILE 150/20KV · ${A.length} aset · data export ${DOC.per ? fmtTanggal(DOC.per) : "tanpa tanggal"}${LIVE ? " · tersimpan di Google Sheets" : ""}`;
    if (!el.firstChild) {
      el.innerHTML = `<div class="grid g3" id="tahiKat"></div>`;
      el.addEventListener("click", e => { const k = e.target.closest("[data-tk]"); if (k) daftar(k.dataset.tk); });
      document.body.insertAdjacentHTML("beforeend", `<dialog class="modal modal-lg tahi-dlg" id="tahiDlg" aria-labelledby="tahiDlgT"><div class="modal-wrap">
        <header class="modal-head"><div><h3 id="tahiDlgT"></h3><p id="tahiDlgS"></p></div><button class="icon-btn" type="button" data-tutup aria-label="Tutup"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></header>
        <div class="modal-body" id="tahiBody"><div id="tahiRingkas"></div>
        <div class="tdb-toolbar"><div class="search"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="tahiQ" type="search" placeholder="Cari jenis aset (PMT, CT…), merk, serial number…" aria-label="Cari aset"></div><span id="tahiSel" class="tahi-sel"></span></div>
        <div class="table-wrap flat"><table class="table tahi-table"><thead><tr><th>Jenis aset</th><th>Merk / tipe</th><th>Serial number</th><th>Lokasi</th><th>Status</th><th>AHI</th><th class="num" title="Persentase kelengkapan data inspeksi">Kualitas data</th></tr></thead><tbody id="tahiRows"></tbody></table><div class="empty" id="tahiEmpty" hidden>Tidak ada aset yang cocok dengan filter.</div></div></div>
        <footer class="modal-foot tdb-foot"><span class="muted" id="tahiCount"></span><span class="tahi-pager" id="tahiPager"></span></footer></div></dialog>`);
      const dlg = $("#tahiDlg");
      $("#tahiQ").addEventListener("input", e => { S.q = e.target.value; S.page = 1; list(); });
      dlg.addEventListener("change", e => { const k = { tahiGi: "gi", tahiSt: "st" }[e.target.id]; if (k) { S[k] = e.target.value; S.page = 1; list(); } });
      dlg.addEventListener("click", e => {
        const p = e.target.closest("[data-tp]"), r = e.target.closest("[data-tr]");
        if (e.target === dlg || e.target.closest("[data-tutup]")) dlg.close();
        else if (e.target.closest("[data-ta]")) { S.all = !S.all; S.page = 1; list(); $("#tahiBody").scrollTop = 0; }
        else if (p) { S.page = +p.dataset.tp; list(); $("#tahiBody").scrollTop = 0; }
        else if (r) buka(+r.dataset.tr);
      });
      dlg.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.matches("tr[data-tr]")) buka(+e.target.dataset.tr); });
    }
    cards(); isi();
  }
  /* Pop-up daftar aset satu kategori */
  function daftar(kat) { Object.assign(S, { kat, gi: "", st: "", q: "", page: 1, all: false }); $("#tahiQ").value = ""; isi(); $("#tahiDlg").showModal(); $("#tahiBody").scrollTop = 0; }
  function isi() {
    if (!S.kat) return;
    const L = A.filter(a => a.komponen === S.kat);
    $("#tahiDlgT").textContent = S.kat; $("#tahiDlgS").textContent = `Inspeksi aset / MTU (AHI) · ${L.length} aset`;
    $("#tahiRingkas").innerHTML = bar(L) + leg(L);
    $("#tahiSel").innerHTML = sel("tahiGi", "Filter lokasi", S.gi, [["", "Semua lokasi"], ...[...new Set(L.map(a => a.gi))].sort().map(g => [g, g])])
      + sel("tahiSt", "Filter penilaian", S.st, [["", "Semua aset"], ["nilai", "Sudah dinilai (AHI)"], ["nol", "Belum dinilai"], ["db", "Ada di database Trafo Mobile"], ["nodb", "Belum ada di database Trafo Mobile"]]);
    list();
  }
  function buka(i) { tdbOpenDetail(i); const s = $("#tahiSec"); if (s) s.scrollIntoView({ block: "start" }); }
  function cards() {
    $("#tahiKat").innerHTML = KAT.map(k => { const L = A.filter(a => a.komponen === k), n = {}; L.forEach(a => n[a.jenis] = (n[a.jenis] || 0) + 1);
      const J = Object.entries(n).sort((a, b) => b[1] - a[1]);
      return `<button type="button" class="card tahi-kat" data-tk="${k}" aria-haspopup="dialog"><span class="tahi-h"><b>${k}</b><strong>${L.length}</strong></span>${bar(L)}${leg(L)}
        <small>${J.slice(0, 6).map(([j, c]) => `${esc(NAMA[j] || j)} ${c}`).join(" · ")}${J.length > 6 ? ` · ${J.length - 6} jenis lain` : ""}</small><span class="tahi-lihat">Lihat daftar aset</span></button>`; }).join("");
  }
  function list() {
    const L = filtered(), per = S.all ? Math.max(1, L.length) : PER, pages = Math.max(1, Math.ceil(L.length / per)); S.page = Math.min(S.page, pages);
    const P = L.slice((S.page - 1) * per, S.page * per);
    $("#tahiRows").innerHTML = P.map(a => { const i = idx(a);
      return `<tr${i >= 0 ? ` data-tr="${i}" tabindex="0"` : ""}><td><b>${esc(jenis(a.jenis))}</b><div class="muted sm">${[a.fasa && `Fasa ${esc(a.fasa)}`, esc(a.fungsi), esc(a.kv)].filter(Boolean).join(" · ")}</div></td>
        <td>${esc(a.merk || "—")}<div class="muted sm">${esc(a.tipe)}</div></td><td><code>${esc(a.sn || "—")}</code></td>
        <td>${esc(a.gi)}<div class="muted sm">${esc(a.upt)}${a.tempat ? ` · ${esc(a.tempat)}` : ""}</div>${i < 0 ? `<div class="tahi-warn">Belum ada di database Trafo Mobile</div>` : ""}</td>
        <td class="sm">${esc(a.status || "—")}</td><td>${badge(lvl(a))}${a.pemicu ? `<div class="tahi-warn">${esc(a.pemicu)}</div>` : ""}${kembar(a).length ? `<div class="muted sm">SN sama tercatat ${kembar(a).length + 1}×</div>` : ""}</td><td class="num">${esc(a.mutu || "—")}</td></tr>`; }).join("");
    $("#tahiEmpty").hidden = L.length > 0;
    $("#tahiCount").textContent = L.length ? `Baris ${(S.page - 1) * per + 1}–${(S.page - 1) * per + P.length} dari ${L.length} aset` : "";
    $("#tahiPager").innerHTML = (L.length > PER ? `<button type="button" class="btn ghost sm" data-ta="1">${S.all ? `Tampilkan ${PER} per halaman` : "Tampilkan semua"}</button>` : "")
      + (pages > 1 ? `<button type="button" class="btn ghost sm" data-tp="${S.page - 1}" aria-label="Halaman sebelumnya" ${S.page <= 1 ? "disabled" : ""}>‹</button><span class="muted sm">${S.page}/${pages}</span><button type="button" class="btn ghost sm" data-tp="${S.page + 1}" aria-label="Halaman berikutnya" ${S.page >= pages ? "disabled" : ""}>›</button>` : "");
  }

  /* ---------- Badge di tabel komponen & bagian di pop-up Detail ---------- */
  const chip = (r, buka) => { const L = of(r); if (!L.length) return "";
    const isi = `${badge(max(L), "AHI ")}<span class="muted sm">${L.length} aset</span>`;
    return buka ? `<button type="button" class="tahi-chip tahi-tog" aria-expanded="false" aria-label="Data AHI ${esc(tdbName(r.komponen))} di ${esc(r.gi)}, ${L.length} aset">${isi}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>` : `<div class="tahi-chip">${isi}</div>`; };

  /* Baris lipat di tabel Daftar Komponen: klik baris membuka data AHI di bawahnya. Pilihan tetap terbuka saat data dimuat ulang. */
  const BUKA = new Set(), kunci = r => [r.komponen, r.sn, r.gi].join("|");
  function lipat() {
    document.querySelectorAll("#tdbRows > .tahi-exp").forEach(x => x.remove());
    document.querySelectorAll("#tdbRows > tr[data-key]").forEach(tr => {
      const b = tr.querySelector(".tahi-tog"), r = TDB.rows[+tr.dataset.i]; if (!b || !r) return;
      const on = BUKA.has(kunci(r)); tr.classList.add("tahi-bisa"); tr.classList.toggle("tahi-on", on); b.setAttribute("aria-expanded", on);
      if (on && !tr.hidden) tr.insertAdjacentHTML("afterend", `<tr class="tahi-exp"><td colspan="${tr.cells.length}"><div class="tahi-in">${detail(r, true)}</div></td></tr>`);
    });
  }
  document.addEventListener("click", e => { // dipasang di document karena file ini dimuat sebelum app.js
    const tr = e.target.closest("#tdbRows > tr[data-key]"), tog = e.target.closest(".tahi-tog");
    if (!tr || !tr.classList.contains("tahi-bisa") || (!tog && (e.target.closest("button, a") || String(getSelection())))) return;
    const k = kunci(TDB.rows[+tr.dataset.i]); BUKA.has(k) ? BUKA.delete(k) : BUKA.add(k); lipat();
  });
  function detail(r, diTabel) {
    const L = urut(of(r)); if (!L.length) return "";
    return `<section class="dsec"${diTabel ? "" : ' id="tahiSec"'}><h4>${icon("pulse", "ic xs")}Inspeksi aset / MTU (AHI) <small>${L.length} aset</small></h4>${bar(L)}${leg(L)}
      <div class="table-wrap flat"><table class="table tahi-dt"><thead><tr><th>Jenis aset</th><th>Merk / tipe</th><th>Serial number</th><th>Tahun</th><th>Status</th><th>AHI</th><th class="num">Kualitas data</th></tr></thead><tbody>
      ${L.map(a => `<tr><td><b>${esc(jenis(a.jenis))}</b><div class="muted sm">${[a.fasa && `Fasa ${esc(a.fasa)}`, esc(a.fungsi), esc(a.tempat)].filter(Boolean).join(" · ")}</div></td><td>${esc(a.merk || "—")}<div class="muted sm">${esc(a.tipe)}</div></td>
        <td><code>${esc(a.sn || "—")}</code><div class="muted sm">TID ${esc(a.tid)}</div></td><td class="sm">${esc(a.buat || "—")}</td><td class="sm">${esc(a.status || "—")}</td><td>${badge(lvl(a))}${a.pemicu ? `<div class="tahi-warn">${esc(a.pemicu)}</div>` : ""}</td><td class="num">${esc(a.mutu || "—")}</td></tr>`).join("")}</tbody></table></div>
      ${L.some(a => kembar(a).length) ? `<p class="muted sm">Ada aset dengan serial number sama yang tercatat lebih dari sekali di Monitoring AHI, jadi nilainya bisa berbeda.</p>` : ""}
      <p class="muted sm">Sumber: export Monitoring AHI ${esc(fmtTanggal(DOC.per))}, ${esc(L[0].gi)}. AHI 1 = Very Good sampai 5 = Critical.</p></section>`;
  }
  return { render, chip, lipat, detail, set, data: () => DOC };
})();
