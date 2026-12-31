/* =========================================================
   PRIORITISASI ANOMALI ALAT UJI — berdasarkan isi kolom Anomali / Kerusakan (+ Kesimpulan, Kronologi)
   Aturan dibaca berurutan; aturan pertama yang cocok menentukan tingkat. Lalu disesuaikan:
   - kondisi SESUDAH "Normal"  -> turun satu tingkat (alat masih dapat dipakai)
   - prioritas dari Evaluasi FASHAR "Tinggi" -> paling rendah P2 (penetapan FASHAR dihormati)
   - issue CLOSE -> ditandai selesai (tidak masuk antrean penanganan)
   Dipakai oleh anomali.js lewat window.anomaliPrioritas(row).
   ========================================================= */
(function () {
  const LV = {
    1: { k: "P1", l: "Kritis", c: "#DC2626", d: "Alat tidak dapat digunakan sama sekali atau membahayakan keselamatan", act: "Segera: ganti/pinjam alat pengganti, usulkan perbaikan atau pengadaan" },
    2: { k: "P2", l: "Tinggi", c: "#EA580C", d: "Hasil uji tidak valid / tidak akurat sehingga tidak dapat dipercaya", act: "Hentikan pemakaian untuk pengujian resmi, jadwalkan kalibrasi/perbaikan" },
    3: { k: "P3", l: "Sedang", c: "#D97706", d: "Fungsi pendukung terganggu, alat masih dapat dipakai terbatas", act: "Rencanakan perbaikan komponen (baterai, layar, kabel, probe, software)" },
    4: { k: "P4", l: "Rendah", c: "#2563EB", d: "Kerusakan minor, fisik ringan atau administratif", act: "Masukkan ke rencana pemeliharaan / pengadaan berikutnya" }
  };
  // [tingkat, kategori, pola, sumber teks] — sumber: "all" = anomali+kesimpulan+kronologi, "ak" = anomali+kesimpulan, "a" = anomali saja
  const RULES = [
    [4, "Administratif / kelengkapan", /tidak (include|termasuk) dalam pengadaan|belum termasuk/, "ak", "tidak include / tidak termasuk dalam pengadaan"],
    [1, "Bahaya keselamatan", /asap|terbakar|hangus|meledak|ledakan|korslet|konslet|overheat|panas berlebih|tersetrum|kebocoran gas/, "all", "asap, terbakar, hangus, meledak, korslet, overheat, panas berlebih, tersetrum, kebocoran gas"],
    [2, "Hidup-mati tidak stabil", /kadang (nyala|hidup) kadang mati|kadang mati|sering mati|sering off/, "a", "kadang nyala kadang mati, sering mati, sering off"],
    [3, "Penyimpanan / software", /sering blank|blank dan harus di ?restar/, "a", "tidak bisa save / simpan, memory card, restart, hang, stuck, lemot, sering blank, software"],
    [1, "Catu daya utama rusak", /(kerusakan|rusak)[^.]{0,20}(power ?supply|power suplai|catu daya)|(power ?supply|power suplai|catu daya)[^.]{0,10}rusak/, "ak", "power supply / catu daya rusak"],
    [1, "Kerusakan fisik berat", /\bpecah\b|\bpatah\b|baling.{0,12}(gak|tidak|ga) bisa|jatuh/, "a", "pecah, patah, jatuh, baling-baling tidak bisa"],
    [1, "Mati total / tidak menyala", /mati total|tidak (bisa |dapat |mau )?(menyala|nyala|hidup|dinyalakan|on)\b|tidak bisa di ?nyalakan|\bmati\b(?! sendiri)|lcd blank|layar (pada alat uji )?blank|layar mati/, "a", "mati total, mati, tidak menyala / tidak bisa hidup / tidak bisa dinyalakan, LCD / layar blank, layar mati"],
    [1, "Tidak dapat menginjeksi / mengukur", /tidak (bisa|dapat|mampu) (men|meng)?(inject|injek|injeksi|trigger|mengalirkan|melakukan pengujian|melakukan pengukuran|pengujian|mengukur|digunakan untuk pengujian)|gagal (inject|injeksi)|inject gagal|tidak bisa (men )?trigger|tidak keluar|tidak terbaca|tidak bunyi saat di ?test|tidak muncul/, "a", "tidak bisa inject / injeksi / trigger, gagal inject, tidak dapat melakukan pengujian / pengukuran, tidak keluar, tidak terbaca, tidak bunyi saat test"],
    [1, "Alat tidak dapat dioperasikan", /tidak (bisa|dapat) (di ?gunakan|di ?pakai|dioperasikan|beroperasi)|tidak berfungsi(?! dengan baik)|rusak total|fungsi 30%/, "ak", "tidak bisa / dapat digunakan, dipakai, dioperasikan; tidak berfungsi; rusak total"],
    [2, "Hasil uji tidak valid / tidak akurat", /tidak (akurat|presisi|valid|stabil|sesuai|tepat)|hasil (uji |ukur |pengukuran )?(acak|kacau|berubah)|acak|hunting|devias|devisiasi|selisih|stagnan|tetap di|berbeda|pembacaan[^.]{0,20}bermasalah|kacau|bad signal|kurang sensitive|tidak sensitif|tidak bisa fokus|susah untuk fokus/, "a", "tidak akurat / presisi / valid / stabil / sesuai, hasil acak / kacau, hunting, deviasi, selisih, stagnan, berbeda dengan alat lain, bad signal, tidak bisa fokus"],
    [2, "Sensor / filter kedaluwarsa", /expired|kadaluarsa|kedaluwarsa|exhaust/, "a", "expired, kedaluwarsa, exhausted"],
    [2, "Tidak lolos kalibrasi", /tidak lolos (uji )?(kalibrasi|kaibrasi|sertifikasi)|lolos kalibrasi|kalibrasi ulang/, "ak", "tidak lolos kalibrasi / sertifikasi, kalibrasi ulang"],
    [2, "Error saat pengujian", /error|eror|gagal|abnormal/, "a", "error, gagal, abnormal"],
    [3, "Catu daya / baterai", /bat(e|t)?r(e|a)?i|baterai|batre|battry|battre|batere|batrai|lowbat|drop|charge|cas\b|ngecas|power supply|power suplai|catu daya|sumber/, "a", "baterai / batre drop, lowbat, tidak bisa dicharge, port charger, tempat / dudukan baterai, sumber"],
    [3, "Layar / tampilan", /layar|lcd|display|touchscreen|monitor|buram/, "a", "layar, LCD, display, touchscreen, monitor, buram"],
    [3, "Penyimpanan / software", /save|simpan|memory|restart|restar|hang|nghang|stuck|lemot|loading|software|capture/, "a", "tidak bisa save / simpan, memory card, restart, hang, stuck, lemot, sering blank, software"],
    [3, "Kabel / probe / konektor", /kabel|probe|channel|konektor|connect|port|keypad|tombol|selector|sensor|laser|kamera/, "a", "kabel, probe, channel, konektor, port, keypad, tombol, selector, sensor, laser, kamera"],
    [3, "Kinerja menurun", /kesulitan|susah|lambat|lemot/, "a", "kesulitan, susah, lambat, lemot"],
    [4, "Fisik ringan", /engsel|oblak|casing|\btas\b|baut|cover/, "a", "engsel, oblak, casing, tas, baut, cover"],
    [2, "Rusak (deskripsi umum)", /rusak|tidak sesuai|bermasalah|anomali/, "ak"]
  ];
  const txt = (r, src) => (src === "a" ? [r.anomali] : src === "ak" ? [r.anomali, r.kesimpulan] : [r.anomali, r.kesimpulan, r.kronologi]).join(" ").toLowerCase().replace(/\s+/g, " ");

  function prio(r) {
    let lvl = 3, kat = "Belum terklasifikasi", alasan = "Deskripsi anomali tidak cocok dengan aturan; perlu dibaca manual";
    for (const [l, k, re, src] of RULES) {
      const m = txt(r, src).match(re);
      if (m) { lvl = l; kat = k; alasan = `Kata kunci “${m[0].trim()}” pada ${src === "a" ? "anomali" : src === "ak" ? "anomali/kesimpulan" : "anomali/kesimpulan/kronologi"}`; break; }
    }
    const base = lvl, notes = [];
    if (/^normal$/i.test(r.sesudah || "") && lvl < 4 && kat !== "Bahaya keselamatan") { lvl++; notes.push("diturunkan 1 tingkat karena kondisi sesudah Normal"); }
    else if (/^50%$/.test(r.sesudah || "") && lvl === 1 && kat !== "Bahaya keselamatan") { lvl++; notes.push("diturunkan ke P2 karena kondisi sesudah 50% (masih berfungsi sebagian)"); }
    if (/tinggi/i.test(r.prioritas || "") && lvl > 2) { lvl = 2; notes.push("dinaikkan ke P2 sesuai prioritas Evaluasi FASHAR (Tinggi)"); }
    const selesai = String(r.issue || "").toUpperCase() === "CLOSE";
    return { lvl, base, ...LV[lvl], kat, alasan, notes, selesai };
  }
  window.anomaliPrioritas = prio;
  window.ANOMALI_PRIO_LEVELS = LV;
  window.ANOMALI_PRIO_RULES = RULES.map(([l, k, , src, kw], i) => ({ no: i + 1, lvl: l, kat: k, src, kw }));
})();
