# Dashboard FASHAR UIT JBM

Functional web prototype hasil redesign dari Dashboard FASHAR Looker Studio.

## Menu
0. **Beranda** *(halaman awal: sambutan + foto tim, angka sorotan dari seluruh menu, dan kartu fitur per kelompok menu — `home.js`)*
1. Health Index *(disembunyikan)*
2. Asesmen JAR *(disembunyikan)*
3. Asesmen GI *(disembunyikan)*
4. CUI Jarvis (hasil Climb Up Inspection tower dari export Jarvis)
5. Tower Emergency *(Peralatan ERS — inventaris TE per lokasi & NAMA KONTAINER, dibaca live dari spreadsheet Tower Emergency tiap menit; `tower.js`, cadangan `data/tower-emergency.js`)*
6. Trafo Mobile *(Peralatan ERS — data sheet `2. TRAFO MOBILE` dari Google Sheets: peta lokasi, daftar komponen, tambah/edit, foto)*
7. DC Mobile *(Peralatan ERS — data unit DC mobile dari `DATA_DC_MOBILE_UIT_JBM.xlsx`: ringkasan, peta per ULTG, grafik, tabel & detail)*
8. Alat Berat *(grup tersendiri: Alat Berat & Alat Bantu — Database Kesiapan Alat Berat UIT JBM; data dummy, menunggu sinkronisasi data dari aplikasi WARNOTO)*
9. Filter Minyak *(Alat Berat & Alat Bantu — data unit filter minyak trafo dari `FILTER_MINYAK_UIT_JBM.xlsx`)*
10. HV Test *(Alat Berat & Alat Bantu — alat uji tegangan tinggi, live dari sheet `7. ALAT HV TEST (NEW)`: kartu per alat, grafik kondisi & umur, tabel, detail, tambah/edit & foto)*
10b. Inspeksi Alat *(section **Alat Uji** — monitoring pemeriksaan alat dari export *Data Pemeriksaan*: KPI, rekap % per ULTG per bulan (heatmap), tren, cakupan per UPT & kategori, hasil kebersihan/kelengkapan/fungsi, alat dengan temuan + cek laporan anomali, tabel per alat & riwayat; `inspeksi.js`, data `data/inspeksi-alat.js`)*
10a. Anomali Alat Uji *(section **Alat Uji** — monitoring laporan anomali alat uji dari export SIMANJI: KPI status verifikasi, alur penanganan, per UPT, tren bulanan, jenis alat & merk, kondisi sebelum→sesudah, alat dengan anomali berulang, tabel & detail; `anomali.js`, data `data/anomali-alat-uji.js`)*
10c. Sensor SO2 *(section **Alat Uji** — sisa lifetime sensor SO2 pada SF6 Multi Analyzer: status hari ini, kesiapan per ULTG, jadwal habis)*
11. AO *(section **RKAU** — monitoring program kerja AO, nilai rupiah diburamkan sampai token dimasukkan; data dari spreadsheet RKAU sheet `MONITORING AO`)*
12. Panduan *(kelompok **Bantuan** — panduan penggunaan: mulai cepat, mengenal tampilan, panduan & alur sumber data per menu, cara mengedit, kode akses, FAQ; dengan pencarian — `guide.js`. Menu tersembunyi tidak ikut ditampilkan)*

**Menyembunyikan menu (tanpa menghapus):** isi `hiddenPages` di `config.js` dengan id menu (mis. `["health", "jar", "gi"]`). Menu tersebut hilang dari menu samping dan Beranda, judul kelompok yang kosong ikut hilang, dan alamatnya (`#health`, dst.) dialihkan ke Beranda. Kode & data tetap ada; hapus id dari daftar untuk menampilkannya lagi.

## Status
Menu Trafo Mobile memakai data live Google Sheets (lihat bagian di bawah). Menu lain masih memakai data statis/mock.

## Menjalankan secara lokal
Cukup buka `index.html` menggunakan browser modern.

## Deploy
Struktur ini sudah siap untuk static hosting seperti Vercel.

## Edit Database Trafo Mobile (Google Sheets)

Menu **Database Trafo Mobile** bisa menambah dan mengedit komponen langsung ke sheet
`2. TRAFO MOBILE` di spreadsheet **DATABASE ALAT BERAT UIT JBM**, melalui Google Apps Script.
Tanpa langkah di bawah, halaman tetap tampil dengan data statis (`data/trafo-mobile-db.js`) dalam mode baca saja.

### Setup (sekali saja, oleh pemilik spreadsheet)
1. Buka spreadsheet → **Extensions → Apps Script**.
2. Hapus isi `Code.gs`, lalu tempel seluruh isi file [`apps-script/Code.gs`](apps-script/Code.gs). Simpan.
3. **Project Settings** (ikon roda gigi) → **Script Properties** → **Add script property**:
   - Property: `EDIT_TOKEN`
   - Value: kode akses edit yang hanya dibagikan ke petugas yang boleh mengedit.
4. **Deploy → New deployment** → tipe **Web app**:
   - *Execute as*: **Me**
   - *Who has access*: **Anyone**
   Klik **Deploy**, izinkan akses, lalu salin **Web app URL** (berakhiran `/exec`).
5. Tempel URL tersebut ke `config.js`:
   ```js
   window.FASHAR_CONFIG = { trafoDbApi: "https://script.google.com/macros/s/XXXX/exec" };
   ```
   lalu commit & deploy ulang.

Menu **Pengaturan** (`setting.js`) menyediakan tombol **Salin Code.gs** (isi `apps-script/Code.gs` yang ikut ter-deploy bersama dashboard) dan **Cek versi** (membandingkan `CODE_VERSION` dengan `?action=version`). Naikkan `CODE_VERSION` setiap kali `Code.gs` diubah.

Jika `Code.gs` diubah, gunakan **Deploy → Manage deployments → Edit → Version: New version** agar URL tetap sama.

### Inspeksi Aset / MTU (AHI) di Trafo Mobile
- Sumber: export **Monitoring AHI** semua jenis aset (`.xlsx.xls`). Hanya bay `TRF MOBILE 150/20KV` (termasuk `(INC)`) yang diambil.
- Kategori: *Power Transformer* & *Mobile Power Transformer* → MOBILE POWER TRANSFORMER, *Cubicle* → MOBILE CUBICLE, jenis lain → MOBILE SWITCHGEAR. Dihubungkan ke database lewat kategori + nama gardu induk.
- Kartu per kategori tampil di atas bagian Anomali; klik kartu untuk membuka daftar asetnya sebagai pop-up (cari, filter lokasi/penilaian).
- Di tabel **Daftar Komponen**, klik baris yang memiliki badge AHI untuk membuka/menutup data AHI-nya di bawah baris tersebut (`TAHI.lipat()`).
- **Memperbarui dari dashboard:** tombol **Unggah data AHI** → export dibaca di browser (`trafo-ahi-unggah.js`), perubahan ditampilkan, lalu disimpan ke sheet **`TRAFO MOBILE AHI (NEW)`** (dibuat otomatis) lewat Apps Script `POST ahi_set` (kode akses edit). Semua pengguna membacanya lewat `GET ?action=ahi`.
- **Data bawaan** (dipakai bila belum pernah ada unggahan atau Apps Script tidak terhubung): `python3 tools/xlsx_ahi_to_js.py "<file>"` lalu commit `data/trafo-mobile-ahi.js`. Aturan pembacaan di kedua tempat harus sama. Tampilan: `trafo-ahi.js`.

### Tanggal "Diperbarui" Trafo Mobile
- Mengikuti **waktu perubahan data terakhir**: edit/tambah komponen, foto, riwayat lokasi, atau dokumen BA lewat dashboard; edit langsung di sheet `2. TRAFO MOBILE` / `RIWAYAT LOKASI` (simple trigger `onEdit`); atau isi data yang berubah saat dimuat ulang (sinkronisasi, dicek dengan hash). Disimpan di Script Property `TRAFO_UPDATED` dan dikirim sebagai `updated` oleh Apps Script.
- Arahkan kursor ke chip **Diperbarui** untuk melihat jam perubahannya.

### Cara kerja & keamanan
- **Foto di form Edit (Alat Berat, DC Mobile, Filter Minyak, HV Test) disiapkan dulu**: memilih, menghapus, atau menjadikan foto utama tidak langsung dikirim; semuanya diunggah bersama data saat menekan **Simpan** (sekali isi kode akses). Komponen: `photo-stage.js`.
- **Kode akses edit diingat per komputer**: cukup diketik sekali; setelah berhasil menyimpan, semua form di komputer itu terisi otomatis. Komputer lain wajib memasukkan kode. Tautan **Lupakan** menghapusnya.
- Siapa pun yang membuka dashboard dapat **melihat** data (sama seperti sebelumnya). **Menyimpan** perubahan wajib memasukkan kode akses edit (`EDIT_TOKEN`); kode **cukup dimasukkan sekali per komputer/browser** (diingat setelah berhasil menyimpan, bisa dihapus lewat **Lupakan**). Di komputer lain kode harus dimasukkan lagi.
- Tombol **Detail** menampilkan seluruh informasi baris (termasuk informasi aset, tautan dokumentasi, dan riwayat lokasi). Kolom nilai aset, referensi, dan riwayat hanya bisa diubah langsung di Google Sheets.
- **UPT** dan **Gardu induk** dipilih dari daftar GI/GIS UIT JBM (`data/gi-uit-jbm.js`, dibuat dengan `python3 tools/xlsx_to_gi_list.py "LIST_GI_SE_UIT_JBM.xlsx"`); unit di luar UIT JBM bisa diisi manual. **Nama aset** dibentuk otomatis dari pilihan UPT + gardu induk. Bila nama aset berupa sel gabungan, skrip memisahkan sel itu dulu agar baris lain dalam satu set tidak ikut berubah.
- Baris baru ditambahkan di bawah baris data terakhir. Sebelum mengedit, skrip memastikan isi baris belum berubah di spreadsheet (jika berubah, muat ulang halaman).
- Untuk mengganti kode akses, ubah nilai `EDIT_TOKEN` di Script Properties.

### Memperbarui data statis
Data cadangan (dipakai bila Google Sheets tidak terhubung) dibuat dari file xlsx:
```bash
python3 tools/xlsx_to_trafo_db.py "DATABASE_ALAT_BERAT_UIT_JBM.xlsx"
```

### Peta Lokasi Penempatan
- Peta memakai [Leaflet](https://leafletjs.com) (disimpan di `vendor/leaflet`, lisensi BSD-2) dengan latar peta © OpenStreetMap (tanpa API key; mode gelap memakai filter warna).
- Koordinat tiap gardu induk adalah **perkiraan** dan disimpan di `TDB_COORDS` pada `app.js` (kunci = nama GI tanpa jenis/tegangan, mis. `KALISARI`, `PAITON`). Lokasi baru yang belum punya koordinat tetap tampil di daftar dengan keterangan "belum ada titik peta".

### Foto komponen (Google Drive)
- Foto dikelola di form **Edit komponen**: **Tambah foto** (beberapa sekaligus, maks. 10 per unggahan), **Ganti**, **Keterangan**, dan **Hapus**; perubahan foto langsung tersimpan ke Drive. Pop-up **Detail** menampilkan foto untuk dilihat saja. Klik foto untuk memperbesar.
- Foto disimpan di folder Google Drive `PHOTO_ROOT_ID` pada `apps-script/Code.gs` (bisa diganti lewat Script Property `PHOTO_FOLDER_ID`). Setiap komponen mendapat subfolder sendiri; link subfolder ditulis otomatis ke kolom **LINK FOTO PERALATAN** (kolom Y).
- Foto diperkecil di browser (sisi terpanjang 1920 px, JPEG) sebelum diunggah. Foto yang diganti/dihapus dipindahkan ke **Sampah** Google Drive dan masih bisa dipulihkan.
- Mengunggah/mengubah foto memakai kode akses edit yang sama.
- **Setup:** tempel ulang `apps-script/Code.gs`, lalu **Deploy → Manage deployments → Edit → New version**. Saat diminta, izinkan akses Google Drive. Akun pemilik skrip harus punya akses edit ke folder foto.
- Agar foto tampil di dashboard untuk semua pengguna, folder foto perlu dibagikan **"Siapa saja yang memiliki link — Viewer"**.

### Riwayat perpindahan lokasi
- Setiap komponen diberi **ID tetap** (`TM-0001`, …) di kolom **ID DASHBOARD** (kolom AP) sheet `2. TRAFO MOBILE`; diisi otomatis oleh skrip.
- Riwayat disimpan di sheet **RIWAYAT LOKASI** (dibuat otomatis): tanggal pindah, ID komponen, dari/ke UPT & gardu induk, alasan, no/link BA, waktu pencatatan, sumber.
- Saat **UPT/Gardu induk** diubah di form Edit, muncul isian **Perpindahan lokasi** (tanggal, BA, alasan). Bila komponen lain dengan **Nama aset** sama berada di lokasi yang sama, tersedia pilihan **pindahkan seluruh set** — semua komponen ikut dipindah dan masing-masing tercatat riwayatnya.
- Riwayat lama dapat ditambahkan/dihapus di bagian **Riwayat perpindahan** form Edit. Pop-up Detail menampilkan timeline; tabel menampilkan tanggal pindah terakhir; peta menampilkan rute perpindahan untuk lokasi yang dipilih (hanya GI yang sudah punya koordinat di `TDB_COORDS`).
- **Dokumen BA mobilisasi** dapat diunggah di kotak Perpindahan lokasi maupun di form Tambah riwayat (PDF/JPG/PNG/DOC/DOCX, maks. 15 MB). File disimpan di folder Drive `BA_ROOT_ID` (`apps-script/Code.gs`, bisa diganti lewat Script Property `BA_FOLDER_ID`) dengan nama `BA_Mobilisasi_[GI_ASAL]_ke_[GI_TUJUAN]_[tanggal_diupload]` (mis. `BA_Mobilisasi_GIS_150KV_TANDES_ke_GI_150KV_KALISARI_2026-11-04.pdf`); link-nya tersimpan di kolom NO / LINK BA riwayat. Akun pemilik skrip harus punya akses edit ke folder tersebut.
- Setelah memperbarui `apps-script/Code.gs`, buat **New version** pada deployment.

### DC Mobile (Peralatan ERS)
- Menu **DC Mobile** menampilkan unit DC mobile per UPT/ULTG: kartu ringkasan (total, kondisi normal, kalibrasi kedaluwarsa, belum kalibrasi, unit baru), peta lokasi per ULTG (posisi perkiraan), grafik sebaran per UPT, status kalibrasi, merk & tipe, kondisi & umur unit, tabel dengan filter UPT / status kalibrasi / pencarian, dan pop-up detail seluruh kolom Excel.
- Memperbarui data: `python3 tools/xlsx_alat_to_js.py "DATA_DC_MOBILE_UIT_JBM.xlsx" data/dc-mobile.js DC_MOBILE` lalu commit `data/dc-mobile.js`. Tanggal **Diperbarui** = tanggal `updated_at`/`created_at` terbaru di file.
- Koordinat ULTG/UPT untuk peta ada di `ULTG_COORD` (`alat-export.js`); tambahkan jika ada lokasi baru.

- **Database Google Sheets `4. DC MOBILE (NEW)`** (Apps Script bagian PERALATAN LAIN, `EQ_CFG.dcm`): sheet dibuat otomatis; tombol **Salin 7 data ke sheet** saat sheet kosong; **Tambah DC mobile** / **Edit** (tabel & pop-up detail) menyimpan ke sheet (ID baru `DCM-xxx`); foto per unit diunggah ke subfolder Drive (default folder `FOTO DC MOBILE` di dalam folder foto alat berat, bisa diganti lewat Script Property `DCM_PHOTO_FOLDER_ID`). Modul dashboard: `alat-export-db.js` (aktif bila `alatPage({ db: { kind, sheet } })`).

### Tower Emergency (Peralatan ERS)
- Sumber: spreadsheet Tower Emergency (`1P92IKcPwqLltC4sY_L3BcezIYiuwA0qKnGX6McyZ-6Y`), sheet **LINDSEY BANGIL, TS BABAT, LINDSEY PACITAN, TS TANDES, TS TANAH LOT, SBB KEBONAGUNG**. Kolom bertajuk **NAMA KONTAINER** menjadi acuan: setiap sub-kolom di bawahnya = satu kontainer (Penanggungan, Bromo, Semeru, Kerinci, Argopuro, dst.).
- Tampilan: KPI (lokasi, kontainer, jenis item, item dengan catatan, item berjumlah 0), peta lokasi, komposisi per merek (Lindsey/TS/SBB), kartu lokasi, kartu kontainer (klik untuk filter), grafik per kategori / kontainer / kondisi data, daftar item Grid/List dengan foto, pop-up detail (foto bisa di-zoom).
- **Live, diperbarui tiap menit**: dashboard memanggil Apps Script `?action=te_live` (`apps-script/Code.gs`, bagian TOWER EMERGENCY). Apps Script mengambil tabel tiap sheet dari tampilan htmlview spreadsheet (di-cache ±50 detik), lalu `tower.js` mem-parsing-nya dengan aturan yang sama seperti `tools/sheet_tower_to_js.py`. Data dimuat ulang tiap 60 detik selama tab terbuka (dan saat tab dibuka kembali); tombol **Muat ulang** mengambil data saat itu juga. Spreadsheet harus dapat dibuka dengan link (Viewer). Setelah memperbarui `Code.gs`, buat **New version** pada deployment.
- Bila Apps Script belum diperbarui atau gagal diakses, dashboard memakai data cadangan `data/tower-emergency.js` (atau data live terakhir yang berhasil dimuat). Foto item memakai foto langsung dari spreadsheet, dengan foto lokal `assets/tower/` sebagai cadangan.
- Memperbarui data cadangan: `python3 tools/sheet_tower_to_js.py` (membaca tampilan HTML spreadsheet agar sel gabungan, kolom tersembunyi, dan gambar dalam sel terbaca; foto disimpan di `assets/tower/`), lalu commit `data/tower-emergency.js` dan `assets/tower/`. Spreadsheet harus dapat dibuka dengan link. Titik peta per lokasi ada di `SHEETS` pada skrip tersebut (perkiraan).

### Inspeksi Alat (section Alat Uji)
- Sumber: export **Data Pemeriksaan** (XML Spreadsheet 2003 `.xls`) dengan sheet *Rekap* (UPT, ULTG, Total Alat, Jan–Des %) dan *Pemeriksaan per Peralatan* (satu baris per pemeriksaan; alat yang belum pernah diperiksa satu baris berstatus "Belum"). Memperbarui: `python3 tools/xls_inspeksi_to_js.py "<file>.xls"` lalu commit `data/inspeksi-alat.js`.
- % rekap = alat yang diperiksa pada bulan itu ÷ total alat ULTG (tahun data terakhir). Temuan = hasil pemeriksaan terakhir *Tidak Normal / Tidak Lengkap / Tidak Bersih*; dicocokkan lewat ID alat dengan data menu Anomali Alat Uji.

### Sensor SO2 (section Alat Uji)
- Sumber: spreadsheet *Monitoring Lifetime Sensor SO2 SF6 Analyzer*, sheet **DATA** (tabel utama; berhenti di baris kosong pertama). Tampilan: `so2.js`.
- Kolom LIFETIME berlaku pada tanggal di judul kolomnya (mis. `PER TANGGAL 09/07/2026`). Tanggal habis = tanggal itu + lifetime; sisa hari dihitung terhadap hari ini. Lifetime 0 = habis, tanggal pasti tidak tercatat.
- **Live:** isi `so2SheetId` di `config.js` (akses link harus *Viewer*, karena config.js publik). Browser membaca CSV sheet langsung, tanpa Apps Script.
- **Salinan** (bila `so2SheetId` kosong / gagal dimuat): `python3 tools/csv_so2_to_js.py <DATA.csv> <YYYY-MM-DD>` lalu commit `data/sensor-so2.js`.

### Anomali Alat Uji (section Alat Uji)
- Sumber: export SIMANJI **DATA ANOMALI ALAT UJI** (.xlsx). Memperbarui data: `python3 tools/xlsx_anomali_to_js.py "DATA_ANOMALI_ALAT_UJI_<dd-mm-yyyy>.xlsx"` lalu commit `data/anomali-alat-uji.js`. Tanggal di nama file menjadi tanggal **Diperbarui**; baris "Ringkasan" di akhir tabel tidak dihitung; nilai kondisi berformat persen (mis. 0.5) ditampilkan "50%" seperti di Excel.
- **Prioritas penanganan** (`anomali-prioritas.js`): P1 Kritis (tidak dapat dipakai / bahaya), P2 Tinggi (hasil tidak valid, tidak lolos kalibrasi, error), P3 Sedang (baterai, layar, kabel/probe, software), P4 Rendah (minor/administratif), dari kata kunci kolom Anomali/Kerusakan (+ Kesimpulan; Kronologi untuk tanda bahaya). Penyesuaian: kondisi sesudah Normal turun 1 tingkat, sesudah 50% P1→P2, prioritas FASHAR "Tinggi" minimal P2, issue close ditandai selesai. Aturan & kategori dapat disesuaikan di file tersebut. Tombol **Panduan penentuan prioritas** di kartu prioritas membuka panduan lengkap (tujuan, 4 tingkat dengan contoh dari data, alur penentuan, tabel kata kunci dari `ANOMALI_PRIO_RULES`, penyesuaian, contoh penerapan, tips menulis laporan) dan dapat dicetak. Tabel diurutkan menurut prioritas dan punya tombol **Tampilkan semua data**.
- **Usulan tindak lanjut**: centang laporan (atau dari pop-up detail) lalu tandai *Usulan perbaikan* / *Usulan pengadaan* / *Sesuai saran* (saran = pengadaan bila kesimpulan/mitigasi/catatan menyebut alat baru, pengadaan, penggantian alat, atau obsolete). Kartu **Daftar usulan tindak lanjut**: ringkasan per jenis/UPT/prioritas, ubah jenis & catatan, **Unduh Excel** (sheet Usulan + Ringkasan, `vendor/xlsx/xlsx.mini.min.js` SheetJS, Apache-2.0, dimuat saat dibutuhkan), **Salin tabel**, **Impor Excel** (dicocokkan lewat kolom *Kunci Data*). Usulan disimpan di Google Sheets **`USULAN ANOMALI ALAT UJI (NEW)`** (spreadsheet DATABASE ALAT BERAT UIT JBM, dibuat otomatis; kolom KUNCI DATA, JENIS USULAN, CATATAN USULAN, TANGGAL DIUSULKAN, DIPERBARUI + salinan info alat) lewat Apps Script `GET ?action=au_usulan` dan `POST au_set` (kode akses edit). Bila Apps Script belum mendukung, usulan disimpan di localStorage (`fashar-anomali-usulan-v1`) dan setelah Code.gs diperbarui muncul tombol **Kirim ke Google Sheets** untuk memindahkannya.

### AO (section RKAU)
- Menu AO terbuka untuk semua, tetapi **semua nilai rupiah dan nomor kontrak diburamkan (blur)**. Klik nilai yang buram atau tombol **Tampilkan nilai** lalu masukkan **token akses**; token disimpan di browser komputer itu (localStorage `fashar-ao-token`) sehingga cukup dimasukkan sekali. Tombol **Sembunyikan nilai** menghapus token dan memburamkan lagi. Di komputer lain token harus dimasukkan lagi.
- Data dibaca lewat Apps Script (`doPost` action `ao_get`, bagian MENU AO di `Code.gs`). Token diperiksa terhadap Script Property **`AO_TOKEN`** bila diisi, atau `EDIT_TOKEN` bila tidak. Tanpa token yang benar, server mengganti semua nilai rupiah dan nomor kontrak dengan pengganti (`aoMask_`: hanya penanda ada/tidak dan persentase penyerapan), jadi nilai asli tidak pernah sampai ke browser. Apps Script membaca spreadsheet RKAU (`1RpPBoPXkaPu98nO41LXEuttQi8YkP3AO6xSPRmg-0M0`) dengan akses pemilik script, sehingga spreadsheet sebaiknya dibagikan **Restricted**. Tidak ada data AO yang disimpan di repo. Hanya baca; data diubah di spreadsheet.
- Kolom: NO, PROKER RKAU, JUDUL PROGRAM KERJA, NILAI RAB, NILAI KONTRAK, STATUS PROKER (`<tahap>. <nama>`; tahap 1 Penyusunan RAB, 2 Permohonan PA, 3 Proses Kontrak Laksda, 4 Pelaksanaan Pekerjaan, 5 Proses IPMS & VIP, 6 Terbayar), progres (%), LINK/NO KONTRAK.
- Visualisasi: KPI (jumlah program, total RAB, total kontrak, sudah terbayar, efisiensi RAB→kontrak), tahapan 1–6 (klik untuk filter), tabel (urut, cari, progres) & pop-up detail.
- **Progres penyerapan pagu** dari sheet `PROGRES PAGU` (NO, PROGRAM, PAGU, REALISASI, kolom rincian per pekerjaan sampai sebelum kolom SISA): total pagu / realisasi / sisa / % terserap, daftar per proker RKAU (klik → rincian realisasi per pekerjaan). Total dihitung dari baris program (bukan baris total sheet).

### HV Test (Alat Berat & Alat Bantu)
- Terhubung ke sheet baru **`7. ALAT HV TEST (NEW)`** (Apps Script bagian ALAT HV TEST), dibuat otomatis (NO, NAMA ALAT, MEREK, TIPE, KONDISI + dropdown, TAHUN, LOKASI, KETERANGAN, INSTRUKSI KERJA, LINK FOTO, ID FOTO UTAMA, DIPERBARUI). Saat sheet baru kosong, tombol **Salin data ke sheet baru** menyalin isi sheet lama `7. ALAT HV TEST` (termasuk hyperlink instruksi kerja); sheet lama tidak diubah. Baris diidentifikasi dengan nomor baris + nama alat (cegah salah tulis bila sheet berubah).
- Tambah/edit (kondisi NORMAL/ANOMALI/RUSAK, lokasi & keterangan multi-baris, nama file + link instruksi kerja ditulis sebagai hyperlink), foto per alat di subfolder `FOTO HV TEST` (atau Script Property `HV_PHOTO_FOLDER_ID`).
- Data cadangan: `python3 tools/xlsx_hv_test_to_js.py "HV_TEST.xlsx"` → `data/hv-test.js`.

### Filter Minyak (Alat Berat & Alat Bantu)
- Tampilan sama dengan DC Mobile (modul bersama `alat-export.js`, fungsi `alatPage()`), data dari `FILTER_MINYAK_UIT_JBM.xlsx`.
- Memperbarui data: `python3 tools/xlsx_alat_to_js.py "FILTER_MINYAK_UIT_JBM.xlsx" data/filter-minyak.js FILTER_MINYAK` lalu commit.
- **Database Google Sheets `8. FILTER MINYAK (NEW)`** (`EQ_CFG.fm`): sama seperti DC Mobile — salin 9 data awal, tambah/edit (ID baru `FM-xxx`), foto per unit di subfolder `FOTO FILTER MINYAK` (atau Script Property `FM_PHOTO_FOLDER_ID`).
- Menu baru dengan format export aplikasi alat yang sama cukup: buat file data dengan perintah di atas, tambah `<section id="page-xx" class="page"></section>`, item menu, entri `PAGES` di `app.js`, dan satu baris `alatPage({...})` di akhir `alat-export.js`.

### Alat Berat (Google Sheets "3. ALAT BERAT (NEW)")
- Database live di sheet **`3. ALAT BERAT (NEW)`** pada spreadsheet DATABASE ALAT BERAT UIT JBM, lewat Apps Script yang sama dengan Trafo Mobile (`apps-script/Code.gs`, bagian ALAT BERAT). Sheet dibuat otomatis (header, dropdown validasi, format teks).
- **Pertama kali:** halaman Alat Berat menampilkan tombol **Salin 52 data ke sheet** (butuh kode akses edit) untuk mengisi sheet dari export WARNOTO.
- **Tambah alat** / **Edit** (tabel atau pop-up detail) menyimpan ke sheet; ID baru otomatis `HE-xxx`. Kondisi (Baik / Perlu Service / Rusak), kelayakan, ketersediaan (Tersedia / Dipinjam), surat izin (Tidak ada / Ada / Perlu perpanjangan) + masa berlaku → status Berlaku/Kedaluwarsa dihitung otomatis.
- **Foto per alat** diunggah dari form Edit ke folder Google Drive `AB_PHOTO_ROOT_ID` (subfolder per alat, link di kolom LINK FOTO); bisa pilih **foto utama** dan hapus. Tanpa foto Drive, dipakai thumbnail dari export WARNOTO (`assets/alat-berat/`).
- Tanggal **Diperbarui** = perubahan terakhir (dashboard atau edit langsung di sheet lewat `onEdit`).
- Tanpa koneksi Apps Script, halaman memakai data statis `data/alat-berat.js` (dibuat `python3 tools/xlsx_alat_berat_to_js.py "Alat_Berat_UIT-JBM_<tanggal>.xlsx"`).

### CUI Jarvis (Climb Up Inspection)
- Menu **CUI Jarvis** (grup Inspeksi Transmisi) menampilkan hasil inspeksi tower dari export Jarvis: filter UPT/ULTG/penghantar/tanggal/cari, ringkasan (tower diinspeksi, tower dengan temuan, temuan kritis, korosi P1/P2/P3, temuan lain), grafik per UPT & progres mingguan, **kondisi per item inspeksi** per bagian tower (klik segmen untuk memfilter), **rekap per penghantar** (bisa diurutkan), dan **tabel data per klem** dengan pop-up detail.
- Item Bottom Section, Mid Section (ROW), dan Earth Wire dihitung **per tower** (nilainya sama untuk semua klem di tower tersebut); item Top Section Fasa dihitung **per klem**.
- Pengelompokan keparahan: *Kritis* = PECAH, RANTAS, RETAK, KRITIS; *Korosi P1/P2/P3* sesuai nilai; *Temuan lain* = nilai bukan normal lainnya (KOTOR, TIDAK ADA, TIDAK STANDAR, BAHAYA, HILANG, dll.).
- **Memperbarui data (permanen, tanpa commit):** klik **Unggah file export Jarvis** → pilih file `.xls` dari Jarvis → masukkan kode akses edit (sama dengan Trafo Mobile) → **Simpan permanen**. Apps Script (`apps-script/Code.gs`, aksi `cui_upload`) menyimpan:
  - file asli + data ringkas `CUI_JARVIS_<tanggal_jam>.json` di folder Google Drive CUI Jarvis (`CUI_ROOT_ID`, bisa diganti lewat Script Property `CUI_FOLDER_ID`);
  - isi data terbaru ke sheet **CUI JARVIS DATA** (ditimpa setiap unggahan);
  - catatan unggahan ke sheet **CUI JARVIS UPLOAD** (riwayat, tidak dihapus).
  Kedua sheet berada di spreadsheet khusus **database CUI Jarvis** (`CUI_SPREADSHEET_ID` = `1ZZIjI52Ea2Pg-LslfUGBvaHyqQLMDsf3JXkhIY4VPgc`, bisa diganti lewat Script Property `CUI_SPREADSHEET_ID`), terpisah dari spreadsheet Trafo Mobile; dibuat otomatis saat unggahan pertama. Akun pemilik Apps Script harus punya akses **Editor** ke spreadsheet tersebut. Setelah menempel `Code.gs` baru, jalankan sekali fungsi **`izinkanAkses`** dari editor Apps Script (pilih fungsi → **Run** → izinkan), lalu deploy **New version** — tanpa ini muncul error *You do not have permission to call DriveApp…*.
  Dashboard selalu membaca unggahan terakhir (`GET ?action=cui`) untuk semua pengguna; tanggal **Diperbarui** = tanggal unggah. Daftar unggahan bisa dilihat lewat tautan **Riwayat unggahan**. Tombol **Lihat saja** menampilkan file hanya di browser tanpa menyimpan.
- Data bawaan `data/cui-jarvis.js` saat ini **dikosongkan** (`window.CUI_JARVIS = null`); halaman menampilkan "Belum ada data CUI" sampai ada unggahan. Untuk mengisi data bawaan (dipakai bila Apps Script belum diatur / belum ada unggahan): `python3 tools/jarvis_to_js.py "Jarvis_per_<tanggal>.xls" [--tanggal YYYY-MM-DD]` lalu commit `data/cui-jarvis.js`.
- Kartu ringkasan dapat diklik untuk pop-up detail: rincian per UPT/ULTG & tipe tower, daftar tower bertemuan (urut terparah), rekap & lokasi temuan kritis / korosi P1 (dengan matriks P1–P3) / temuan lain. Baris di pop-up membuka detail klem.
