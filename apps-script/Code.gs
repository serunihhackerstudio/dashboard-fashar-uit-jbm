/**
 * FASHAR UIT JBM — API Database Trafo Mobile
 * ------------------------------------------------------------
 * Pasang skrip ini di spreadsheet DATABASE ALAT BERAT UIT JBM
 * (Extensions → Apps Script), lalu deploy sebagai Web app.
 * Panduan lengkap: README.md bagian "Edit Database Trafo Mobile".
 *
 * GET  <url>                         → daftar komponen (JSON)
 * GET  <url>?action=photos&row=N      → daftar foto komponen di baris N
 * POST <url> (text/plain) → {token, action, row, expect, ...}
 *      action: "add" | "update" | "photo_upload" | "photo_replace" | "photo_caption" | "photo_delete"
 *              | "move_add" | "move_delete" | "ba_upload" | "cui_upload"
 * GET  <url>?action=cui              → data CUI Jarvis terbaru + riwayat unggahan
 * GET  <url>?action=ab               → data Alat Berat (sheet "3. ALAT BERAT (NEW)")
 * GET  <url>?action=ab_photos&id=ID  → daftar foto satu alat berat
 * POST action: "ab_add" | "ab_update" | "ab_seed" | "ab_photo_upload" | "ab_photo_delete" | "ab_photo_cover"
 *      (data alat berat; foto disimpan per alat di folder AB_PHOTO_ROOT_ID)
 * GET  <url>?action=eq&kind=dcm      → data DC Mobile (sheet "4. DC MOBILE (NEW)")
 * GET  <url>?action=eq&kind=fm       → data Filter Minyak (sheet "8. FILTER MINYAK (NEW)")
 * GET  <url>?action=hv               → data alat HV test (sheet "7. ALAT HV TEST", sheet yang sudah ada)
 * GET  <url>?action=hv_photos&row=N&expect=NAMA
 * POST action: "hv_add" | "hv_update" | "hv_photo_upload" | "hv_photo_delete" | "hv_photo_cover" (baris + expect)
 * GET  <url>?action=eq_photos&kind=dcm&id=ID
 * GET  <url>?action=ahi              → data AHI Trafo Mobile (sheet "TRAFO MOBILE AHI (NEW)"); POST action "ahi_set" = ganti isinya
 * GET  <url>?action=te_live           → tabel sheet spreadsheet DATA TOWER EMERGENCY (baca saja, cache ±50 detik)
 * POST action: "eq_seed" | "eq_add" | "eq_update" | "eq_photo_upload" | "eq_photo_delete" | "eq_photo_cover"  + kind
 *
 * CUI Jarvis: file export Jarvis yang diunggah dari dashboard disimpan permanen di
 * folder CUI_ROOT_ID (file asli + data ringkas JSON). Isi data terbaru juga ditulis
 * ke sheet CUI_DATA_SHEET dan setiap unggahan dicatat di sheet CUI_LOG_SHEET —
 * keduanya di spreadsheet DATABASE CUI JARVIS (CUI_SPREADSHEET_ID), terpisah dari
 * spreadsheet Trafo Mobile.
 *
 * Dokumen BA mobilisasi disimpan di folder BA_ROOT_ID dengan nama
 * "BA_Mobilisasi_[GI_ASAL]_ke_[GI_TUJUAN]_[tanggal_diupload]".
 *
 * Riwayat perpindahan disimpan di sheet MOVE_SHEET ("RIWAYAT LOKASI"), dibuat otomatis.
 * Setiap komponen diberi ID tetap (kolom ID DASHBOARD, kolom AP) sebagai penghubung riwayat.
 *
 * Foto disimpan di Google Drive: satu subfolder per komponen di dalam folder PHOTO_ROOT_ID.
 * Link subfolder ditulis otomatis ke kolom LINK FOTO PERALATAN (kolom Y).
 *
 * Respons GET dan setiap perubahan menyertakan "updated" (waktu perubahan terakhir, ISO)
 * untuk tanggal "Diperbarui" di dashboard.
 *
 * GET mengirim semua kolom (termasuk informasi aset & riwayat lokasi) untuk
 * pop-up Detail. POST hanya mengubah kolom di EDITABLE.
 */
const SHEET_NAME = '2. TRAFO MOBILE';
const HEADER_ROWS = 2;
// nomor kolom (1 = A) sesuai header sheet
const COLS = {
  no: 1, komponen: 2, sn: 3, merk: 4, kv: 5, mva: 6, upt: 7, gi: 8, tahun: 9, status: 10,
  keterangan: 11, anomali: 12, tindakLanjut: 13, statusAnomali: 14, dokumenAnomali: 15, namaAset: 16,
  nomorTid: 17, nomorAsset: 18, nilaiAset1: 19, refAset1: 20, nilaiAset2: 21, refAset2: 22, identitas: 23,
  tanggalOperasi: 24, linkFoto: 25, linkNameplate: 26, linkPemeliharaan: 27, powerInspect: 28, lokasiAwal: 29,
  id: 42 // ID DASHBOARD (kolom AP), diisi otomatis
};
const ID_PREFIX = 'TM-';
const MOVE_SHEET = 'RIWAYAT LOKASI';
const MOVE_HEAD = ['ID RIWAYAT', 'TANGGAL PINDAH', 'ID KOMPONEN', 'KOMPONEN', 'SERIAL NUMBER', 'DARI UPT', 'DARI GARDU INDUK',
  'KE UPT', 'KE GARDU INDUK', 'ALASAN / KETERANGAN', 'NO / LINK BA', 'DICATAT PADA', 'SUMBER'];
const LINKS = ['linkFoto', 'linkNameplate', 'linkPemeliharaan', 'dokumenAnomali'];
const RIWAYAT_COL = 30, TAHUN = [2020, 2021, 2022, 2023, 2024, 2025]; // AD.. : (LOKASI, BA) per tahun
const EDITABLE = ['no', 'komponen', 'sn', 'merk', 'kv', 'mva', 'upt', 'gi', 'tahun', 'status',
  'keterangan', 'anomali', 'tindakLanjut', 'statusAnomali', 'identitas', 'namaAset'];
const NUMERIC = ['no', 'mva', 'tahun'];
const TEXT = ['sn', 'kv', 'identitas']; // dipaksa teks agar "150/20" / "0119…" tidak diubah Sheets
const STATUSES = ['OPERASI', 'STANDBY', 'RUSAK', ''];
// Folder Google Drive tempat foto. Bisa diganti lewat Script Properties: PHOTO_FOLDER_ID
const PHOTO_ROOT_ID = '1JdXBnRUftLg5WbQxzbCKCTg_CkUIUZCi';
const PHOTO_MAX_BYTES = 10 * 1024 * 1024;
// Folder Google Drive untuk dokumen BA mobilisasi. Bisa diganti lewat Script Properties: BA_FOLDER_ID
const BA_ROOT_ID = '1x2GoZITJm-Pf-yARe2vpGm0FU3s28SwT';
const BA_MAX_BYTES = 15 * 1024 * 1024;
const BA_MIME = {
  'application/pdf': '.pdf', 'image/jpeg': '.jpg', 'image/png': '.png',
  'application/msword': '.doc', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx'
};
// Folder Google Drive untuk file export CUI Jarvis. Bisa diganti lewat Script Properties: CUI_FOLDER_ID
const CUI_ROOT_ID = '1s7bQoZpSj4pTjk1RMmU79KN39pqiXEZb';
// Spreadsheet khusus database CUI Jarvis. Bisa diganti lewat Script Properties: CUI_SPREADSHEET_ID
const CUI_SPREADSHEET_ID = '1ZZIjI52Ea2Pg-LslfUGBvaHyqQLMDsf3JXkhIY4VPgc';
const CUI_LOG_SHEET = 'CUI JARVIS UPLOAD';
const CUI_DATA_SHEET = 'CUI JARVIS DATA';
const CUI_LOG_HEAD = ['ID UNGGAH', 'TANGGAL UNGGAH', 'WAKTU UNGGAH', 'NAMA FILE', 'JUMLAH KLEM', 'JUMLAH TOWER',
  'PERIODE AWAL', 'PERIODE AKHIR', 'LINK FILE ASLI', 'LINK DATA JSON', 'ID FILE JSON'];
const CUI_FIELDS = [['upt', 'UPT'], ['ultg', 'ULTG'], ['gi', 'GI'], ['penghantar', 'PENGHANTAR'], ['lokasi', 'LOKASI'], ['clamp', 'CLAMP'],
  ['tanggal', 'TANGGAL INSPEKSI'], ['tipe', 'TIPE TOWER'], ['halaman', 'HALAMAN TOWER'], ['acd', 'ACD'], ['chimney', 'CHIMNEY'], ['stub', 'STUB'],
  ['nomor', 'NOMOR TOWER'], ['plat', 'PLAT TANDA BAHAYA'], ['stepbolt', 'STEP BOLT'], ['row', 'RIGHT OF WAY'], ['isolator', 'ISOLATOR'],
  ['aksCold', 'AKSESORIS SISI COLD'], ['aksHot', 'AKSESORIS SISI HOT'], ['konduktor', 'KONDUKTOR'], ['gap', 'GAP ARCHING'],
  ['ewKond1', 'KONDUKTOR EARTH WIRE LINE 1'], ['ewKond2', 'KONDUKTOR EARTH WIRE LINE 2'], ['ewAks1', 'AKSESORIS EARTH WIRE LINE 1'],
  ['ewAks2', 'AKSESORIS EARTH WIRE LINE 2'], ['ket', 'KETERANGAN']];
const CUI_MAX_ROWS = 200000;

/**
 * Jalankan SEKALI dari editor Apps Script (pilih "izinkanAkses" → Run) untuk
 * memberi izin Drive & Sheets yang dibutuhkan foto, BA, dan penyimpanan CUI Jarvis.
 * Setelah itu Deploy → Manage deployments → Edit → New version → Deploy.
 */
function izinkanAkses() {
  const p = PropertiesService.getScriptProperties();
  const out = [
    'Spreadsheet Trafo Mobile: ' + SpreadsheetApp.getActive().getName(),
    'Spreadsheet CUI Jarvis: ' + cuiSpreadsheet_().getName(),
    'Folder CUI Jarvis: ' + cuiFolder_().getName(),
    'Folder foto: ' + DriveApp.getFolderById(p.getProperty('PHOTO_FOLDER_ID') || PHOTO_ROOT_ID).getName(),
    'Folder BA: ' + DriveApp.getFolderById(p.getProperty('BA_FOLDER_ID') || BA_ROOT_ID).getName(),
    'Folder foto alat berat: ' + abPhotoRoot_().getName(),
    'Folder foto DC Mobile: ' + eqPhotoRoot_(EQ_CFG.dcm).getName(),
    'Folder foto Filter Minyak: ' + eqPhotoRoot_(EQ_CFG.fm).getName(),
    'Folder foto HV test: ' + hvPhotoRoot_().getName(),
    'Sheet HV test: ' + (SpreadsheetApp.getActive().getSheetByName(HV_SHEET) ? HV_SHEET : 'belum ada (dibuat saat salin data awal)'),
    'Sheet sumber HV test: ' + (SpreadsheetApp.getActive().getSheetByName(HV_SRC_SHEET) ? HV_SRC_SHEET : 'TIDAK DITEMUKAN')
  ];
  // uji izin tulis Drive (butuh scope penuh .../auth/drive): buat lalu buang file uji
  const tmp = cuiFolder_().createFile('cek_izin.txt', 'uji izin tulis ' + new Date());
  tmp.setTrashed(true);
  out.push('Tulis ke folder CUI: OK');
  Logger.log('Izin OK:\n' + out.join('\n'));
  return out;
}

/* Versi Code.gs — cek deployment aktif: buka <url web app>?action=version */
const CODE_VERSION = '2026-12-31.2 (unggah data AHI Trafo Mobile)';

function doGet(e) {
  try {
    const p = (e && e.parameter) || {};
    if (p.action === 'version') return json_({ ok: true, version: CODE_VERSION });
    if (p.action === 'photos') {
      const sh = sheet_(), r = checkRow_(sh, p.row, p.expect);
      const folder = photoFolder_(sh, r, false);
      return json_({ ok: true, folder: folder ? folder.getUrl() : null, photos: folder ? listPhotos_(folder) : [] });
    }
    if (p.action === 'cui') return json_(cuiLatest_());
    if (p.action === 'ab') return json_(abGet_());
    if (p.action === 'ab_photos') return json_(abPhotos_(p.id));
    if (p.action === 'eq') return json_(eqGet_(p.kind));
    if (p.action === 'eq_photos') return json_(eqPhotos_(p.kind, p.id));
    if (p.action === 'hv') return json_(hvGet_());
    if (p.action === 'hv_photos') return json_(hvPhotos_(p.row, p.expect));
    if (p.action === 'te_live') return json_(teLive_());
    if (p.action === 'au_usulan') return json_(auGet_());
    if (p.action === 'ahi') return json_(ahiGet_());
    ensureIds_(sheet_());
    const rows = readRows_(), moves = readMoves_();
    return json_({ ok: true, source: 'DATABASE ALAT BERAT UIT JBM — ' + SHEET_NAME, rows: rows, moves: moves, updated: syncUpdated_(rows, moves) });
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const token = PropertiesService.getScriptProperties().getProperty('EDIT_TOKEN');
    if (!token && req.action !== 'ao_get') return json_({ ok: false, code: 'config', error: 'EDIT_TOKEN belum diatur di Script Properties.' });
    if (req.action === 'ao_get') {
      // Menu AO: terbuka untuk semua, tetapi nilai rupiah hanya dikirim bila token benar
      // (token = AO_TOKEN di Script Properties, atau EDIT_TOKEN bila AO_TOKEN tidak diisi)
      const aoTok = PropertiesService.getScriptProperties().getProperty('AO_TOKEN') || token;
      const full = !!aoTok && !!req.token && req.token === aoTok;
      const out = aoGet_();
      if (!full) aoMask_(out);
      out.unlocked = full;
      if (req.token && !full) { out.code = 'auth'; out.authError = 'Token akses salah.'; }
      return json_(out);
    }
    if (req.token !== token) return json_({ ok: false, code: 'auth', error: 'Kode akses edit salah.' });

    if (req.action === 'cui_upload') return json_(cuiUpload_(req));
    if (String(req.action || '').indexOf('ab_') === 0) return json_(abAction_(req));
    if (String(req.action || '').indexOf('eq_') === 0) return json_(eqAction_(req));
    if (String(req.action || '').indexOf('hv_') === 0) return json_(hvAction_(req));
    if (req.action === 'au_set') return json_(auSet_(req));
    if (req.action === 'ahi_set') return json_(changed_(ahiSet_(req)));

    const sh = sheet_();
    // req.data berisi isian form hanya untuk add/update; pada photo_* dan ba_upload isinya file (teks base64)
    const isForm = req.action === 'update' || req.action === 'add';
    const data = isForm ? validate_(req.data && typeof req.data === 'object' ? req.data : {}) : {};

    if (req.action === 'update') {
      const r = Number(req.row);
      if (!(r > HEADER_ROWS && r <= sh.getLastRow())) return json_({ ok: false, error: 'Baris tidak valid.' });
      const current = sh.getRange(r, COLS.komponen).getDisplayValue().trim();
      if (req.expect != null && current !== String(req.expect).trim()) {
        return json_({ ok: false, code: 'conflict', error: 'Baris ini sudah berubah di spreadsheet. Muat ulang data lalu coba lagi.' });
      }
      let moved = 0;
      if (req.move && ('upt' in data || 'gi' in data)) moved = moveLocation_(sh, r, data, req.move);
      EDITABLE.forEach(k => { if (k in data && !(moved && (k === 'upt' || k === 'gi'))) write_(sh, r, k, data[k]); });
      return json_(changed_({ ok: true, row: readRow_(sh, r), moved: moved }));
    }

    if (String(req.action || '').indexOf('photo_') === 0) return json_(changed_(photoAction_(sh, req)));
    if (req.action === 'move_add' || req.action === 'move_delete') return json_(changed_(moveAction_(sh, req)));
    if (req.action === 'ba_upload') return json_(changed_(baUpload_(sh, req)));

    if (req.action === 'add') {
      const r = lastDataRow_(sh) + 1;
      EDITABLE.forEach(k => { if (k in data) write_(sh, r, k, data[k]); });
      ensureIds_(sh);
      return json_(changed_({ ok: true, row: readRow_(sh, r) }));
    }
    return json_({ ok: false, error: 'Aksi tidak dikenal.' });
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

/* ---------- Tanggal perubahan terakhir data Trafo Mobile ----------
 * TRAFO_UPDATED (Script Property) = waktu perubahan terakhir, diperbarui saat:
 *  - edit / tambah / foto / riwayat / BA lewat dashboard (changed_)
 *  - sheet diedit langsung di Google Sheets (simple trigger onEdit)
 *  - isi data berbeda dari pemuatan sebelumnya (sinkronisasi; dicek lewat hash di doGet)
 */
function markUpdated_() {
  const now = new Date().toISOString();
  PropertiesService.getScriptProperties().setProperties({ TRAFO_UPDATED: now, TRAFO_HASH_STALE: '1' });
  return now;
}
function changed_(o) {
  if (o && o.ok) o.updated = markUpdated_();
  return o;
}
function syncUpdated_(rows, moves) {
  const props = PropertiesService.getScriptProperties();
  const hash = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify([rows, moves]), Utilities.Charset.UTF_8));
  const p = props.getProperties();
  let updated = p.TRAFO_UPDATED;
  if (p.TRAFO_HASH !== hash) {
    // perubahan sudah tercatat (dashboard/onEdit) → cukup simpan hash baru; selain itu catat waktu sinkronisasi ini
    if (!updated) updated = fileUpdated_() || new Date().toISOString(); // pertama kali: pakai waktu ubah file spreadsheet
    else if (p.TRAFO_HASH && p.TRAFO_HASH_STALE !== '1') updated = new Date().toISOString();
    props.setProperties({ TRAFO_HASH: hash, TRAFO_UPDATED: updated });
    props.deleteProperty('TRAFO_HASH_STALE'); // dihapus (bukan dikosongkan) agar halaman Script Properties tetap bisa disimpan
  }
  return updated;
}
function fileUpdated_() {
  try { return DriveApp.getFileById(SpreadsheetApp.getActive().getId()).getLastUpdated().toISOString(); } catch (err) { return null; }
}
/* Simple trigger: berjalan otomatis saat sheet Trafo Mobile / riwayat diedit langsung di spreadsheet */
function onEdit(e) {
  try {
    const name = e && e.range && e.range.getSheet().getName();
    if (name === SHEET_NAME || name === MOVE_SHEET || name === AHI_SHEET) markUpdated_();
    if (name === AB_SHEET) PropertiesService.getScriptProperties().setProperty('AB_UPDATED', new Date().toISOString());
    if (name === AU_SHEET) PropertiesService.getScriptProperties().setProperty('AU_UPDATED', new Date().toISOString());
    if (name === HV_SHEET) PropertiesService.getScriptProperties().setProperty('HV_UPDATED', new Date().toISOString());
    Object.keys(EQ_CFG).forEach(k => { if (name === EQ_CFG[k].sheet) PropertiesService.getScriptProperties().setProperty('EQ_UPDATED_' + k, new Date().toISOString()); });
  } catch (err) { /* abaikan */ }
}

/* ---------- ID komponen & riwayat perpindahan ---------- */
/* Isi kolom ID DASHBOARD (TM-0001, …) untuk baris komponen yang belum punya ID. */
function ensureIds_(sh) {
  const last = lastDataRow_(sh);
  if (last <= HEADER_ROWS) return;
  const head = sh.getRange(1, COLS.id);
  if (!String(head.getDisplayValue()).trim()) head.setValue('ID DASHBOARD').setFontWeight('bold');
  const n = last - HEADER_ROWS;
  const komp = sh.getRange(HEADER_ROWS + 1, COLS.komponen, n, 1).getDisplayValues();
  const rng = sh.getRange(HEADER_ROWS + 1, COLS.id, n, 1), ids = rng.getDisplayValues();
  let max = 0, missing = false;
  ids.forEach(r => { const m = String(r[0]).match(/^TM-(\d+)$/); if (m) max = Math.max(max, Number(m[1])); });
  const out = ids.map((r, i) => {
    if (String(r[0]).trim() || !String(komp[i][0]).trim()) return [r[0]];
    missing = true; max++; return [ID_PREFIX + ('000' + max).slice(-4)];
  });
  if (missing) rng.setValues(out);
}

function moveSheet_(create) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(MOVE_SHEET);
  if (!sh && create) {
    sh = ss.insertSheet(MOVE_SHEET);
    sh.getRange(1, 1, 1, MOVE_HEAD.length).setValues([MOVE_HEAD]).setFontWeight('bold').setBackground('#0B2545').setFontColor('#FFFFFF');
    sh.setFrozenRows(1);
    sh.getRange('B:B').setNumberFormat('dd-mm-yyyy');
  }
  return sh;
}

function fmtDate_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return String(v || '').trim() || null;
}

function readMoves_() {
  const sh = moveSheet_(false);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, MOVE_HEAD.length).getValues()
    .filter(v => String(v[0]).trim())
    .map(v => ({
      id: String(v[0]), tanggal: fmtDate_(v[1]), kompId: String(v[2]), komponen: String(v[3] || ''), sn: String(v[4] || ''),
      dariUpt: String(v[5] || ''), dariGi: String(v[6] || ''), keUpt: String(v[7] || ''), keGi: String(v[8] || ''),
      alasan: String(v[9] || ''), ba: String(v[10] || ''), dicatat: v[11] instanceof Date ? v[11].toISOString() : String(v[11] || ''),
      sumber: String(v[12] || '')
    }));
}

function cleanMove_(m) {
  m = m || {};
  const s = (v, n) => String(v == null ? '' : v).trim().slice(0, n || 300);
  const out = { tanggal: s(m.tanggal, 10), alasan: s(m.alasan, 500), ba: s(m.ba, 500),
    dariUpt: s(m.dariUpt), dariGi: s(m.dariGi), keUpt: s(m.keUpt), keGi: s(m.keGi), set: !!m.set };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(out.tanggal)) throw new Error('Tanggal pindah wajib diisi (format YYYY-MM-DD).');
  ['alasan', 'ba', 'dariUpt', 'dariGi', 'keUpt', 'keGi'].forEach(k => { if (/^[=+\-@]/.test(out[k])) out[k] = "'" + out[k]; });
  return out;
}

function appendMove_(rec, m, sumber) {
  const sh = moveSheet_(true);
  const id = 'MV-' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd-HHmmss') + '-' + Math.floor(Math.random() * 1000);
  const p = m.tanggal.split('-').map(Number);
  sh.appendRow([id, new Date(p[0], p[1] - 1, p[2]), rec.id || '', rec.komponen || '', rec.sn || '',
    m.dariUpt, m.dariGi, m.keUpt, m.keGi, m.alasan, m.ba, new Date(), sumber]);
  return id;
}

const norm_ = v => String(v || '').toUpperCase().replace(/\s+/g, '');

/* Ubah lokasi (UPT/GI) baris r — dan seluruh set bila move.set — lalu catat riwayatnya. Mengembalikan jumlah komponen yang dipindah. */
function moveLocation_(sh, r, data, move) {
  const m = cleanMove_(move);
  ensureIds_(sh);
  const recs = readRows_(), me = recs.filter(x => x._row === r)[0];
  if (!me) throw new Error('Baris tidak ditemukan.');
  const keUpt = 'upt' in data ? data.upt : me.upt, keGi = 'gi' in data ? data.gi : me.gi;
  if (norm_(keUpt) === norm_(me.upt) && norm_(keGi) === norm_(me.gi)) return 0;
  const targets = m.set && me.namaAset
    ? recs.filter(x => x.namaAset === me.namaAset && norm_(x.upt) === norm_(me.upt) && norm_(x.gi) === norm_(me.gi))
    : [me];
  targets.forEach(t => {
    appendMove_(t, { tanggal: m.tanggal, alasan: m.alasan, ba: m.ba, dariUpt: t.upt || '', dariGi: t.gi || '', keUpt: keUpt, keGi: keGi },
      targets.length > 1 ? 'Otomatis (satu set)' : 'Otomatis');
    if ('upt' in data) write_(sh, t._row, 'upt', data.upt);
    if ('gi' in data) write_(sh, t._row, 'gi', data.gi);
  });
  return targets.length;
}

function moveAction_(sh, req) {
  const r = checkRow_(sh, req.row, req.expect);
  ensureIds_(sh);
  const me = readRow_(sh, r);
  if (req.action === 'move_add') {
    const m = cleanMove_(req.move);
    if (!m.keGi && !m.keUpt) throw new Error('Isi lokasi tujuan (UPT / gardu induk).');
    appendMove_(me, m, 'Manual');
    return { ok: true, moves: readMoves_() };
  }
  const ms = moveSheet_(false);
  if (!ms || ms.getLastRow() < 2) throw new Error('Riwayat tidak ditemukan.');
  const vals = ms.getRange(2, 1, ms.getLastRow() - 1, 3).getDisplayValues();
  for (let i = 0; i < vals.length; i++) {
    if (vals[i][0] === String(req.moveId)) {
      if (vals[i][2] !== me.id) throw new Error('Riwayat ini bukan milik komponen tersebut.');
      ms.deleteRow(i + 2);
      return { ok: true, moves: readMoves_() };
    }
  }
  throw new Error('Riwayat tidak ditemukan.');
}

/* ---------- dokumen BA mobilisasi (Google Drive) ---------- */
function baUpload_(sh, req) {
  checkRow_(sh, req.row, req.expect);
  const mime = String(req.mime || '');
  if (!BA_MIME[mime]) throw new Error('Format dokumen BA harus PDF, JPG, PNG, DOC, atau DOCX.');
  const bytes = Utilities.base64Decode(String(req.data || ''));
  if (!bytes.length) throw new Error('File dokumen BA kosong.');
  if (bytes.length > BA_MAX_BYTES) throw new Error('Ukuran dokumen BA melebihi 15 MB.');
  const part = v => String(v || '').toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'TIDAK_DIKETAHUI';
  const date = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  const base = 'BA_Mobilisasi_' + part(req.dariGi) + '_ke_' + part(req.keGi) + '_' + date, ext = BA_MIME[mime];
  const id = PropertiesService.getScriptProperties().getProperty('BA_FOLDER_ID') || BA_ROOT_ID;
  const folder = DriveApp.getFolderById(id);
  let name = base + ext, n = 2;
  while (folder.getFilesByName(name).hasNext()) name = base + '_' + (n++) + ext; // hindari nama ganda di hari yang sama
  const f = folder.createFile(Utilities.newBlob(bytes, mime, name));
  return { ok: true, url: f.getUrl(), name: name };
}

/* ---------- foto (Google Drive) ---------- */
function checkRow_(sh, row, expect) {
  const r = Number(row);
  if (!(r > HEADER_ROWS && r <= sh.getLastRow())) throw new Error('Baris tidak valid.');
  const current = sh.getRange(r, COLS.komponen).getDisplayValue().trim();
  if (expect != null && expect !== '' && current !== String(expect).trim()) {
    throw new Error('Baris ini sudah berubah di spreadsheet. Muat ulang data lalu coba lagi.');
  }
  return r;
}

function photoRoot_() {
  const id = PropertiesService.getScriptProperties().getProperty('PHOTO_FOLDER_ID') || PHOTO_ROOT_ID;
  return DriveApp.getFolderById(id);
}

/* Subfolder foto komponen: dibaca dari kolom LINK FOTO, dibuat bila belum ada (create = true). */
function photoFolder_(sh, r, create) {
  const cell = sh.getRange(r, COLS.linkFoto);
  const rt = cell.getRichTextValue();
  const url = String((rt && rt.getLinkUrl()) || cell.getDisplayValue() || '').trim();
  const m = url.match(/folders\/([\w-]+)/);
  if (m) {
    try { return DriveApp.getFolderById(m[1]); }
    catch (err) { throw new Error('Folder foto pada kolom LINK FOTO PERALATAN tidak dapat diakses oleh skrip.'); }
  }
  if (url) throw new Error('Kolom LINK FOTO PERALATAN sudah berisi tautan lain (bukan folder Google Drive). Kosongkan dulu bila ingin memakai fitur foto.');
  if (!create) return null;
  const v = sh.getRange(r, 1, 1, COLS.gi).getDisplayValues()[0];
  const name = ['Baris ' + r, v[COLS.komponen - 1], v[COLS.sn - 1] && 'SN ' + v[COLS.sn - 1], v[COLS.gi - 1]].filter(String).join(' - ');
  const folder = photoRoot_().createFolder(name);
  write_(sh, r, 'linkFoto', folder.getUrl());
  return folder;
}

function photoInfo_(f) {
  const id = f.getId();
  return {
    id: id, name: f.getName(), caption: f.getDescription() || '', created: f.getDateCreated().toISOString(),
    updated: f.getLastUpdated().toISOString(), size: f.getSize(),
    thumb: 'https://drive.google.com/thumbnail?id=' + id + '&sz=w480',
    full: 'https://drive.google.com/thumbnail?id=' + id + '&sz=w1600',
    view: f.getUrl()
  };
}

function listPhotos_(folder) {
  const out = [], it = folder.getFiles();
  while (it.hasNext()) {
    const f = it.next();
    if (/^image\//.test(f.getMimeType())) out.push(photoInfo_(f));
  }
  return out.sort((a, b) => a.created < b.created ? -1 : 1);
}

function photoBlob_(req) {
  const mime = String(req.mime || '');
  if (!/^image\/(jpeg|png|webp|gif)$/.test(mime)) throw new Error('Format file harus berupa gambar (JPG/PNG/WEBP).');
  const bytes = Utilities.base64Decode(String(req.data || ''));
  if (!bytes.length) throw new Error('File foto kosong.');
  if (bytes.length > PHOTO_MAX_BYTES) throw new Error('Ukuran foto melebihi 10 MB.');
  const base = String(req.name || 'foto').replace(/[^\w.\- ]+/g, '_').slice(0, 80);
  const stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd-HHmmss');
  return Utilities.newBlob(bytes, mime, stamp + '_' + base);
}

function photoInFolder_(folder, fileId) {
  const f = DriveApp.getFileById(String(fileId || ''));
  const parents = f.getParents();
  while (parents.hasNext()) if (parents.next().getId() === folder.getId()) return f;
  throw new Error('Foto tidak ditemukan di folder komponen ini.');
}

function photoAction_(sh, req) {
  const r = checkRow_(sh, req.row, req.expect);
  const caption = String(req.caption == null ? '' : req.caption).trim().slice(0, 500);
  if (req.action === 'photo_upload') {
    const folder = photoFolder_(sh, r, true);
    const f = folder.createFile(photoBlob_(req));
    if (caption) f.setDescription(caption);
    return { ok: true, folder: folder.getUrl(), photo: photoInfo_(f) };
  }
  const folder = photoFolder_(sh, r, false);
  if (!folder) throw new Error('Komponen ini belum memiliki folder foto.');
  const old = photoInFolder_(folder, req.fileId);
  if (req.action === 'photo_replace') {
    const f = folder.createFile(photoBlob_(req));
    f.setDescription(req.caption == null ? (old.getDescription() || '') : caption);
    old.setTrashed(true); // foto lama dipindah ke Sampah Drive (bisa dipulihkan)
    return { ok: true, folder: folder.getUrl(), photo: photoInfo_(f), replaced: old.getId() };
  }
  if (req.action === 'photo_caption') {
    old.setDescription(caption);
    return { ok: true, photo: photoInfo_(old) };
  }
  if (req.action === 'photo_delete') {
    old.setTrashed(true); // dipindah ke Sampah Drive (bisa dipulihkan 30 hari)
    return { ok: true, deleted: old.getId() };
  }
  return { ok: false, error: 'Aksi foto tidak dikenal.' };
}

/* ---------- helpers ---------- */
function sheet_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(SHEET_NAME);
  if (!sh) throw new Error('Sheet "' + SHEET_NAME + '" tidak ditemukan.');
  return sh;
}

function validate_(d) {
  const out = {};
  EDITABLE.forEach(k => {
    if (!(k in d)) return;
    let v = d[k] == null ? '' : String(d[k]).trim();
    if (v.length > 2000) throw new Error('Isian "' + k + '" terlalu panjang.');
    out[k] = v;
  });
  if ('komponen' in out && !out.komponen) throw new Error('Komponen wajib diisi.');
  if ('status' in out) {
    out.status = out.status.toUpperCase();
    if (STATUSES.indexOf(out.status) < 0) throw new Error('Status tidak valid.');
  }
  if (out.tahun && !/^\d{4}$/.test(out.tahun)) throw new Error('Tahun harus 4 digit.');
  if (out.mva && !/^\d+([.,]\d+)?$/.test(out.mva)) throw new Error('Kapasitas (MVA) harus angka.');
  return out;
}

function write_(sh, r, key, v) {
  let val = v;
  if (v === '') val = '';
  else if (NUMERIC.indexOf(key) >= 0 && /^\d+([.,]\d+)?$/.test(v)) val = Number(v.replace(',', '.'));
  else if (TEXT.indexOf(key) >= 0) val = /^[1-9]\d{0,14}$/.test(v) ? Number(v) : "'" + v;
  else if (/^[=+\-@]/.test(v)) val = "'" + v; // cegah isian dianggap rumus
  const cell = sh.getRange(r, COLS[key]);
  if (cell.isPartOfMerge()) {
    // sel gabungan (mis. Nama aset satu set unit): pisahkan dulu, isi semua baris dengan nilai lama,
    // lalu ubah hanya baris ini — baris lain dalam set tidak berubah.
    const m = cell.getMergedRanges()[0];
    const top = m.getCell(1, 1).getValue();
    m.breakApart();
    m.setValue(top);
  }
  cell.setValue(val);
}

function lastDataRow_(sh) {
  const n = sh.getLastRow();
  if (n <= HEADER_ROWS) return HEADER_ROWS;
  const vals = sh.getRange(HEADER_ROWS + 1, COLS.komponen, n - HEADER_ROWS, 1).getDisplayValues();
  for (let i = vals.length - 1; i >= 0; i--) if (String(vals[i][0]).trim()) return HEADER_ROWS + 1 + i;
  return HEADER_ROWS;
}

function readRows_() {
  const sh = sheet_();
  const last = lastDataRow_(sh);
  if (last <= HEADER_ROWS) return [];
  const width = Math.max(RIWAYAT_COL - 1 + TAHUN.length * 2, COLS.id);
  const range = sh.getRange(HEADER_ROWS + 1, 1, last - HEADER_ROWS, width);
  const vals = range.getDisplayValues();
  const rich = range.getRichTextValues();
  // isi nilai sel gabungan ke semua baris dalam rentangnya
  range.getMergedRanges().forEach(m => {
    const r0 = m.getRow() - HEADER_ROWS - 1, c0 = m.getColumn() - 1;
    const top = m.getCell(1, 1).getDisplayValue();
    for (let r = 0; r < m.getNumRows(); r++) for (let c = 0; c < m.getNumColumns(); c++) {
      if (vals[r0 + r] && c0 + c < width) vals[r0 + r][c0 + c] = top;
    }
  });
  return vals.map((v, i) => {
    const rec = toRec_(v, HEADER_ROWS + 1 + i);
    LINKS.forEach(k => { const rt = rich[i][COLS[k] - 1]; const url = rt && rt.getLinkUrl(); if (url) rec[k] = url; });
    return rec;
  }).filter(r => r.komponen);
}

function readRow_(sh, r) {
  return readRows_().filter(x => x._row === r)[0] || null;
}

function toRec_(v, rowNum) {
  const rec = { _row: rowNum };
  Object.keys(COLS).forEach(k => {
    const s = String(v[COLS[k] - 1] == null ? '' : v[COLS[k] - 1]).trim();
    rec[k] = s || null;
  });
  rec.status = (rec.status || 'BELUM DIPASTIKAN').toUpperCase();
  if (rec.namaAset) rec.namaAset = rec.namaAset.replace(/–/g, '-');
  rec.powerInspect = rec.powerInspect === '✅';
  rec.riwayat = TAHUN.map((t, i) => ({
    tahun: t,
    lokasi: String(v[RIWAYAT_COL - 1 + i * 2] || '').trim() || null,
    ba: String(v[RIWAYAT_COL + i * 2] || '').trim() || null
  }));
  return rec;
}

/* ---------- CUI Jarvis: penyimpanan permanen ---------- */
function cuiFolder_() {
  const id = PropertiesService.getScriptProperties().getProperty('CUI_FOLDER_ID') || CUI_ROOT_ID;
  return DriveApp.getFolderById(id);
}

function cuiSpreadsheet_() {
  const id = PropertiesService.getScriptProperties().getProperty('CUI_SPREADSHEET_ID') || CUI_SPREADSHEET_ID;
  return SpreadsheetApp.openById(id);
}

function cuiLogSheet_(create) {
  const ss = cuiSpreadsheet_();
  let sh = ss.getSheetByName(CUI_LOG_SHEET);
  if (!sh && create) {
    sh = ss.insertSheet(CUI_LOG_SHEET);
    sh.getRange(1, 1, 1, CUI_LOG_HEAD.length).setValues([CUI_LOG_HEAD]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

/* Validasi data ringkas hasil parsing di browser: {source, periode, keys, dict, rows} */
function cuiValidate_(doc) {
  if (!doc || typeof doc !== 'object') throw new Error('Data CUI kosong.');
  const allowed = CUI_FIELDS.map(f => f[0]);
  const keys = Array.isArray(doc.keys) ? doc.keys.map(String) : [];
  if (!keys.length || keys.some(k => allowed.indexOf(k) < 0)) throw new Error('Kolom data CUI tidak dikenali.');
  if (keys.indexOf('lokasi') < 0 || keys.indexOf('tanggal') < 0) throw new Error('Kolom Lokasi/Tanggal Inspeksi tidak ada.');
  const dict = {};
  keys.forEach(k => {
    const d = doc.dict && doc.dict[k];
    if (!Array.isArray(d)) throw new Error('Kamus nilai kolom ' + k + ' tidak valid.');
    dict[k] = d.map(v => String(v == null ? '' : v).slice(0, 500));
  });
  const rows = Array.isArray(doc.rows) ? doc.rows : [];
  if (!rows.length) throw new Error('Tidak ada baris data CUI.');
  if (rows.length > CUI_MAX_ROWS) throw new Error('Jumlah baris CUI terlalu banyak.');
  rows.forEach(r => {
    if (!Array.isArray(r) || r.length !== keys.length) throw new Error('Baris data CUI tidak valid.');
    r.forEach((c, j) => { if (!(c >= 0 && c < dict[keys[j]].length && c % 1 === 0)) throw new Error('Baris data CUI tidak valid.'); });
  });
  const ti = keys.indexOf('tanggal'), ds = rows.map(r => dict.tanggal[r[ti]]).sort();
  return {
    source: String(doc.source || 'export Jarvis').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 150),
    periode: [ds[0], ds[ds.length - 1]], keys: keys, dict: dict, rows: rows
  };
}

function cuiUpload_(req) {
  const doc = cuiValidate_(req.doc);
  const tz = Session.getScriptTimeZone(), now = new Date();
  const tanggal = Utilities.formatDate(now, tz, 'yyyy-MM-dd'), waktu = Utilities.formatDate(now, tz, 'HH:mm:ss');
  const stamp = Utilities.formatDate(now, tz, 'yyyy-MM-dd_HHmmss');
  const folder = cuiFolder_();
  const li = doc.keys.indexOf('lokasi'), towers = {};
  doc.rows.forEach(r => { towers[doc.dict.lokasi[r[li]]] = 1; });
  const nTower = Object.keys(towers).length;

  // 1) file asli (dikirim terkompresi gzip + base64 dari browser; opsional)
  let asli = null;
  if (req.file && req.file.gz) {
    const gz = Utilities.newBlob(Utilities.base64Decode(String(req.file.gz)), 'application/x-gzip', 'f.gz');
    const blob = Utilities.ungzip(gz);
    blob.setName(stamp + '_' + doc.source).setContentType('application/vnd.ms-excel');
    asli = folder.createFile(blob);
  }
  // 2) data ringkas JSON — dibaca dashboard sebagai data terbaru
  const out = { source: doc.source, periode: doc.periode, diunggah: tanggal, diunggahPada: tanggal + ' ' + waktu,
    keys: doc.keys, dict: doc.dict, rows: doc.rows };
  const jf = folder.createFile(Utilities.newBlob(JSON.stringify(out), 'application/json', 'CUI_JARVIS_' + stamp + '.json'));

  // 3) sheet data terbaru (ditimpa setiap unggahan)
  cuiWriteData_(doc, tanggal);

  // 4) log unggahan
  const log = cuiLogSheet_(true), id = 'CUI-' + stamp;
  const lr = log.getRange(log.getLastRow() + 1, 1, 1, CUI_LOG_HEAD.length);
  lr.setNumberFormat('@'); // tanggal & periode disimpan sebagai teks yyyy-MM-dd
  lr.setValues([[id, tanggal, waktu, doc.source, String(doc.rows.length), String(nTower), doc.periode[0], doc.periode[1],
    asli ? asli.getUrl() : '', jf.getUrl(), jf.getId()]]);
  const history = cuiHistory_(log);
  return { ok: true, doc: out, upload: history[0], history: history };
}

function cuiWriteData_(doc, tanggal) {
  const ss = cuiSpreadsheet_();
  const sh = ss.getSheetByName(CUI_DATA_SHEET) || ss.insertSheet(CUI_DATA_SHEET);
  sh.clearContents();
  const fields = CUI_FIELDS.filter(f => doc.keys.indexOf(f[0]) >= 0);
  const idx = fields.map(f => doc.keys.indexOf(f[0]));
  const values = [fields.map(f => f[1])].concat(doc.rows.map(r => idx.map(j => {
    const v = doc.dict[doc.keys[j]][r[j]];
    return /^[=+\-@]/.test(v) ? "'" + v : v; // cegah teks dibaca sebagai rumus
  })));
  if (sh.getMaxRows() < values.length) sh.insertRowsAfter(sh.getMaxRows(), values.length - sh.getMaxRows());
  if (sh.getMaxColumns() < fields.length) sh.insertColumnsAfter(sh.getMaxColumns(), fields.length - sh.getMaxColumns());
  const rng = sh.getRange(1, 1, values.length, fields.length);
  rng.setNumberFormat('@');
  rng.setValues(values);
  sh.getRange(1, 1, 1, fields.length).setFontWeight('bold');
  sh.setFrozenRows(1);
  sh.getRange(1, fields.length + 2).setValue('Data terbaru: ' + doc.source + ' (diunggah ' + tanggal + ')');
}

function cuiHistory_(log) {
  if (!log || log.getLastRow() < 2) return [];
  const n = Math.min(log.getLastRow() - 1, 50);
  const v = log.getRange(log.getLastRow() - n + 1, 1, n, CUI_LOG_HEAD.length).getDisplayValues();
  return v.reverse().map(r => ({ id: r[0], tanggal: r[1], waktu: r[2], file: r[3], klem: Number(r[4]) || 0, tower: Number(r[5]) || 0,
    periode: [r[6], r[7]], asli: r[8] || null, json: r[9] || null, jsonId: r[10] }));
}

/* Data CUI terbaru (unggahan terakhir) + riwayat unggahan */
function cuiLatest_() {
  const history = cuiHistory_(cuiLogSheet_(false));
  for (let i = 0; i < history.length; i++) {
    try {
      const doc = JSON.parse(DriveApp.getFileById(history[i].jsonId).getBlob().getDataAsString());
      return { ok: true, doc: doc, history: history };
    } catch (err) { /* file JSON terhapus — coba unggahan sebelumnya */ }
  }
  return { ok: true, doc: null, history: history };
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/* =========================================================
   ALAT BERAT — sheet "3. ALAT BERAT (NEW)" + foto per alat di Google Drive
   ========================================================= */
const AB_SHEET = '3. ALAT BERAT (NEW)';
// Folder Google Drive foto alat berat. Bisa diganti lewat Script Properties: AB_PHOTO_FOLDER_ID
const AB_PHOTO_ROOT_ID = '1E6e3BLeYh4Y8ETWGfkz4aJ5RXA4RTUxL';
const AB_COLS = [
  ['id', 'ID'], ['upt', 'UPT'], ['lokasi', 'GUDANG / LOKASI'], ['nama', 'NAMA ALAT'], ['kategori', 'KATEGORI'], ['fungsi', 'FUNGSI'],
  ['jenisAset', 'JENIS ASET'], ['merk', 'MERK / TYPE'], ['kapasitas', 'KAPASITAS'], ['noSeri', 'NO. SERI'], ['tahun', 'TAHUN'],
  ['kondisi', 'KONDISI'], ['kondisiCatatan', 'CATATAN KONDISI'], ['kelayakan', 'KELAYAKAN'], ['ketersediaan', 'KETERSEDIAAN'],
  ['jumlah', 'JUMLAH'], ['satuan', 'SATUAN'], ['suratIzin', 'SURAT IZIN'], ['izinBerlaku', 'MASA BERLAKU SURAT IZIN'],
  ['suratIzinUrl', 'LINK SURAT IZIN'], ['spesifikasi', 'SPESIFIKASI'], ['linkFoto', 'LINK FOTO'], ['fotoUtama', 'ID FOTO UTAMA'],
  ['diperbarui', 'DIPERBARUI']
];
const AB_KEYS = AB_COLS.map(c => c[0]);
const AB_COL = Object.fromEntries(AB_COLS.map((c, i) => [c[0], i + 1]));
const AB_SYSTEM = ['linkFoto', 'fotoUtama', 'diperbarui']; // diisi skrip, tidak dari form
const AB_ENUM = {
  kategori: ['Crane', 'Forklift', 'Manlift', 'Alat Pendukung', 'Truck'], kondisi: ['Baik', 'Perlu Service', 'Rusak'],
  kelayakan: ['Layak', 'Tidak layak'], ketersediaan: ['Tersedia', 'Dipinjam'], suratIzin: ['Tidak ada', 'Ada', 'Perlu perpanjangan'],
  jenisAset: ['Alat Berat', 'Alat Bantu']
};

function abSheet_(create) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(AB_SHEET);
  if (!sh && create) {
    sh = ss.insertSheet(AB_SHEET);
    sh.getRange(1, 1, 1, AB_COLS.length).setValues([AB_COLS.map(c => c[1])]).setFontWeight('bold').setBackground('#0b2545').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    sh.getRange(2, 1, sh.getMaxRows() - 1, AB_COLS.length).setNumberFormat('@');
    Object.keys(AB_ENUM).forEach(k => sh.getRange(2, AB_COL[k], sh.getMaxRows() - 1, 1)
      .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(AB_ENUM[k], true).setAllowInvalid(false).build()));
    sh.autoResizeColumns(1, AB_COLS.length);
  }
  return sh;
}
function abPhotoRoot_() {
  return DriveApp.getFolderById(PropertiesService.getScriptProperties().getProperty('AB_PHOTO_FOLDER_ID') || AB_PHOTO_ROOT_ID);
}
function abRows_(sh) {
  if (!sh || sh.getLastRow() < 2) return [];
  const v = sh.getRange(2, 1, sh.getLastRow() - 1, AB_COLS.length).getDisplayValues();
  const out = [];
  v.forEach((r, i) => {
    if (!String(r[0]).trim()) return;
    const o = { _row: i + 2 };
    AB_KEYS.forEach((k, j) => { o[k] = String(r[j]).trim() || null; });
    o.fotoUrl = o.fotoUtama ? 'https://drive.google.com/thumbnail?id=' + o.fotoUtama + '&sz=w800' : null;
    out.push(o);
  });
  return out;
}
function abGet_() {
  const sh = abSheet_(false);
  const p = PropertiesService.getScriptProperties();
  return { ok: true, sheet: !!sh, source: 'DATABASE ALAT BERAT UIT JBM — ' + AB_SHEET, rows: abRows_(sh), updated: p.getProperty('AB_UPDATED') || fileUpdated_() };
}
function abFind_(sh, id) {
  id = String(id || '').trim();
  if (!id || sh.getLastRow() < 2) return 0;
  const ids = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getDisplayValues();
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]).trim() === id) return i + 2;
  return 0;
}
function abClean_(d, withId) {
  const o = {};
  AB_KEYS.forEach(k => {
    if (AB_SYSTEM.indexOf(k) >= 0 || (k === 'id' && !withId) || !(k in (d || {}))) return;
    let v = String(d[k] == null ? '' : d[k]).replace(/\s+/g, ' ').trim().slice(0, 500);
    if (/^[=+\-@]/.test(v)) v = "'" + v; // cegah dibaca sebagai rumus
    if (v && AB_ENUM[k] && AB_ENUM[k].indexOf(v) < 0) throw new Error('Nilai "' + v + '" tidak valid untuk ' + AB_COLS[AB_COL[k] - 1][1] + '.');
    if (k === 'tahun' && v && !/^\d{4}$/.test(v)) throw new Error('Tahun harus 4 digit, mis. 2024.');
    if (k === 'izinBerlaku' && v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Error('Masa berlaku surat izin harus berformat tanggal.');
    if (k === 'jumlah' && v && !/^\d{1,5}$/.test(v)) throw new Error('Jumlah harus angka.');
    if (k === 'suratIzinUrl' && v && !/^https?:\/\//.test(v)) throw new Error('Link surat izin harus diawali http(s)://');
    o[k] = v;
  });
  return o;
}
function abWrite_(sh, r, o) {
  o.diperbarui = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm');
  Object.keys(o).forEach(k => sh.getRange(r, AB_COL[k]).setNumberFormat('@').setValue(o[k]));
}
function abRowObj_(sh, r) { return abRows_(sh).filter(x => x._row === r)[0] || null; }
function abNextId_(sh) {
  let max = 0;
  abRows_(sh).forEach(x => { const m = String(x.id).match(/^HE-(\d+)$/); if (m) max = Math.max(max, Number(m[1])); });
  return 'HE-' + ('00' + (max + 1)).slice(-3);
}
function abChanged_(o) {
  if (o && o.ok) { o.updated = new Date().toISOString(); PropertiesService.getScriptProperties().setProperty('AB_UPDATED', o.updated); }
  return o;
}
function abPhotoFolder_(sh, r, create) {
  const row = abRowObj_(sh, r);
  const m = String(row.linkFoto || '').match(/folders\/([\w-]+)/);
  if (m) {
    try { return DriveApp.getFolderById(m[1]); } catch (err) { throw new Error('Folder foto alat ini tidak dapat diakses oleh skrip.'); }
  }
  if (!create) return null;
  const folder = abPhotoRoot_().createFolder([row.id, row.nama, row.upt].filter(String).join(' - '));
  sh.getRange(r, AB_COL.linkFoto).setValue(folder.getUrl());
  return folder;
}
function abPhotos_(id) {
  const sh = abSheet_(false), r = sh ? abFind_(sh, id) : 0;
  if (!r) return { ok: false, error: 'Alat ' + id + ' tidak ditemukan di sheet ' + AB_SHEET + '.' };
  const folder = abPhotoFolder_(sh, r, false), row = abRowObj_(sh, r);
  return { ok: true, folder: folder ? folder.getUrl() : null, cover: row.fotoUtama, photos: folder ? listPhotos_(folder) : [] };
}
function abAction_(req) {
  const sh = abSheet_(true);
  if (req.action === 'ab_seed') {
    if (abRows_(sh).length) return { ok: false, error: 'Sheet ' + AB_SHEET + ' sudah berisi data.' };
    const rows = (Array.isArray(req.rows) ? req.rows : []).slice(0, 1000).map(d => abClean_(d, true)).filter(o => o.id);
    if (!rows.length) return { ok: false, error: 'Tidak ada data untuk disalin.' };
    const now = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm');
    const values = rows.map(o => AB_KEYS.map(k => k === 'diperbarui' ? now : (o[k] || '')));
    sh.getRange(2, 1, values.length, AB_COLS.length).setNumberFormat('@').setValues(values);
    return abChanged_({ ok: true, rows: abRows_(sh) });
  }
  if (req.action === 'ab_add') {
    const o = abClean_(req.data, true);
    if (!o.nama) return { ok: false, error: 'Nama alat wajib diisi.' };
    if (o.id && abFind_(sh, o.id)) return { ok: false, error: 'ID ' + o.id + ' sudah dipakai.' };
    if (!o.id) o.id = abNextId_(sh);
    const r = Math.max(sh.getLastRow(), 1) + 1;
    abWrite_(sh, r, o);
    return abChanged_({ ok: true, row: abRowObj_(sh, r) });
  }
  const r = abFind_(sh, req.id);
  if (!r) return { ok: false, code: 'conflict', error: 'Alat ' + req.id + ' tidak ditemukan di sheet. Muat ulang data lalu coba lagi.' };
  if (req.action === 'ab_update') {
    abWrite_(sh, r, abClean_(req.data, false));
    return abChanged_({ ok: true, row: abRowObj_(sh, r) });
  }
  if (req.action === 'ab_photo_upload') {
    const folder = abPhotoFolder_(sh, r, true);
    const f = folder.createFile(photoBlob_(req));
    const caption = String(req.caption || '').trim().slice(0, 500);
    if (caption) f.setDescription(caption);
    if (!abRowObj_(sh, r).fotoUtama) sh.getRange(r, AB_COL.fotoUtama).setValue(f.getId());
    return abChanged_({ ok: true, photo: photoInfo_(f), row: abRowObj_(sh, r) });
  }
  const folder = abPhotoFolder_(sh, r, false);
  if (!folder) return { ok: false, error: 'Alat ini belum punya foto.' };
  const f = photoInFolder_(folder, req.fileId);
  if (req.action === 'ab_photo_cover') {
    sh.getRange(r, AB_COL.fotoUtama).setValue(f.getId());
    return abChanged_({ ok: true, row: abRowObj_(sh, r) });
  }
  if (req.action === 'ab_photo_delete') {
    f.setTrashed(true);
    if (abRowObj_(sh, r).fotoUtama === f.getId()) {
      const rest = listPhotos_(folder);
      sh.getRange(r, AB_COL.fotoUtama).setValue(rest.length ? rest[0].id : '');
    }
    return abChanged_({ ok: true, row: abRowObj_(sh, r) });
  }
  return { ok: false, error: 'Aksi tidak dikenal.' };
}

/* =========================================================
   PERALATAN LAIN (format export aplikasi alat) — DC Mobile, dst.
   Satu set fungsi untuk beberapa sheet; konfigurasi di EQ_CFG.
   ========================================================= */
const EQ_COLS = [
  ['id', 'ID ALAT'], ['upt', 'UPT'], ['ultg', 'ULTG / SUBUNIT'], ['gi', 'GARDU INDUK'], ['lokasi', 'LOKASI PENYIMPANAN'], ['nama', 'NAMA ALAT'],
  ['kategori', 'KATEGORI'], ['bidang', 'BIDANG'], ['merk', 'MERK'], ['tipe', 'TYPE'], ['satuan', 'SATUAN'], ['jumlah', 'JUMLAH'],
  ['tahun', 'TAHUN PEROLEHAN'], ['sn', 'SERIAL NUMBER'], ['kalibrasi', 'STATUS KALIBRASI'], ['sertifikat', 'SERTIFIKAT KALIBRASI'],
  ['tglKalibrasi', 'TGL KALIBRASI TERAKHIR'], ['tglKadaluarsa', 'TGL KEDALUWARSA KALIBRASI'], ['rencanaKalibrasi', 'RENCANA KALIBRASI'],
  ['lembaga', 'LEMBAGA KALIBRASI'], ['kondisi', 'KONDISI'], ['kondisiPerbaikan', 'KONDISI PERBAIKAN'], ['anomali', 'ANOMALI'],
  ['keterangan', 'KETERANGAN'], ['harga', 'HARGA PEROLEHAN'], ['noAktiva', 'NO. AKTIVA'], ['noKontrak', 'NO. KONTRAK'],
  ['linkFoto', 'LINK FOTO'], ['fotoUtama', 'ID FOTO UTAMA'], ['diperbarui', 'DIPERBARUI']
];
const EQ_KEYS = EQ_COLS.map(c => c[0]);
const EQ_COL = Object.fromEntries(EQ_COLS.map((c, i) => [c[0], i + 1]));
const EQ_ENUM = { kalibrasi: ['AKTIF', 'BELUM KALIBRASI', 'EXPIRED'], kondisi: ['NORMAL', 'PERLU PERBAIKAN', 'RUSAK'] };
const EQ_DATE = ['tglKalibrasi', 'tglKadaluarsa', 'rencanaKalibrasi'];
// Folder foto: Script Property <photoProp> bila diisi; jika tidak, subfolder <photoName> dibuat otomatis di folder foto alat berat
const EQ_CFG = {
  dcm: { sheet: '4. DC MOBILE (NEW)', idPrefix: 'DCM-', photoProp: 'DCM_PHOTO_FOLDER_ID', photoName: 'FOTO DC MOBILE' },
  fm: { sheet: '8. FILTER MINYAK (NEW)', idPrefix: 'FM-', photoProp: 'FM_PHOTO_FOLDER_ID', photoName: 'FOTO FILTER MINYAK' }
};

function eqCfg_(kind) {
  const c = EQ_CFG[String(kind || '')];
  if (!c) throw new Error('Jenis data tidak dikenal: ' + kind);
  return c;
}
function eqSheet_(c, create) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(c.sheet);
  if (!sh && create) {
    sh = ss.insertSheet(c.sheet);
    sh.getRange(1, 1, 1, EQ_COLS.length).setValues([EQ_COLS.map(x => x[1])]).setFontWeight('bold').setBackground('#0b2545').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    sh.getRange(2, 1, sh.getMaxRows() - 1, EQ_COLS.length).setNumberFormat('@');
    Object.keys(EQ_ENUM).forEach(k => sh.getRange(2, EQ_COL[k], sh.getMaxRows() - 1, 1)
      .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(EQ_ENUM[k], true).setAllowInvalid(false).build()));
    sh.autoResizeColumns(1, EQ_COLS.length);
  }
  return sh;
}
function eqPhotoRoot_(c) {
  const id = PropertiesService.getScriptProperties().getProperty(c.photoProp);
  if (id) return DriveApp.getFolderById(id);
  const root = abPhotoRoot_(), it = root.getFoldersByName(c.photoName);
  return it.hasNext() ? it.next() : root.createFolder(c.photoName);
}
function eqRows_(sh) {
  if (!sh || sh.getLastRow() < 2) return [];
  const v = sh.getRange(2, 1, sh.getLastRow() - 1, EQ_COLS.length).getDisplayValues(), out = [];
  v.forEach((r, i) => {
    if (!String(r[0]).trim()) return;
    const o = { _row: i + 2 };
    EQ_KEYS.forEach((k, j) => { o[k] = String(r[j]).trim() || null; });
    o.fotoUrl = o.fotoUtama ? 'https://drive.google.com/thumbnail?id=' + o.fotoUtama + '&sz=w800' : null;
    out.push(o);
  });
  return out;
}
function eqGet_(kind) {
  const c = eqCfg_(kind), sh = eqSheet_(c, false);
  return { ok: true, kind: kind, sheet: !!sh, source: 'DATABASE ALAT BERAT UIT JBM — ' + c.sheet, rows: eqRows_(sh),
    updated: PropertiesService.getScriptProperties().getProperty('EQ_UPDATED_' + kind) || fileUpdated_() };
}
function eqFind_(sh, id) {
  id = String(id || '').trim();
  if (!id || sh.getLastRow() < 2) return 0;
  const ids = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getDisplayValues();
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]).trim() === id) return i + 2;
  return 0;
}
function eqClean_(d, withId) {
  const o = {};
  EQ_KEYS.forEach(k => {
    if (['linkFoto', 'fotoUtama', 'diperbarui'].indexOf(k) >= 0 || (k === 'id' && !withId) || !(k in (d || {}))) return;
    let v = String(d[k] == null ? '' : d[k]).replace(/\s+/g, ' ').trim().slice(0, 500);
    if (/^[=+\-@]/.test(v)) v = "'" + v;
    if (k === 'kalibrasi' || k === 'kondisi') v = v.toUpperCase();
    if (v && EQ_ENUM[k] && EQ_ENUM[k].indexOf(v) < 0) throw new Error('Nilai "' + v + '" tidak valid untuk ' + EQ_COLS[EQ_COL[k] - 1][1] + '.');
    if (k === 'tahun' && v && !/^\d{4}$/.test(v)) throw new Error('Tahun perolehan harus 4 digit.');
    if (EQ_DATE.indexOf(k) >= 0 && v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Error('Tanggal harus berformat yyyy-mm-dd.');
    if (k === 'jumlah' && v && !/^\d{1,5}$/.test(v)) throw new Error('Jumlah harus angka.');
    o[k] = v;
  });
  return o;
}
function eqWrite_(sh, r, o) {
  o.diperbarui = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm');
  Object.keys(o).forEach(k => sh.getRange(r, EQ_COL[k]).setNumberFormat('@').setValue(o[k]));
}
function eqRowObj_(sh, r) { return eqRows_(sh).filter(x => x._row === r)[0] || null; }
function eqChanged_(kind, o) {
  if (o && o.ok) { o.updated = new Date().toISOString(); PropertiesService.getScriptProperties().setProperty('EQ_UPDATED_' + kind, o.updated); }
  return o;
}
function eqPhotoFolder_(c, sh, r, create) {
  const row = eqRowObj_(sh, r), m = String(row.linkFoto || '').match(/folders\/([\w-]+)/);
  if (m) {
    try { return DriveApp.getFolderById(m[1]); } catch (err) { throw new Error('Folder foto alat ini tidak dapat diakses oleh skrip.'); }
  }
  if (!create) return null;
  const folder = eqPhotoRoot_(c).createFolder([row.id, row.nama, row.ultg || row.upt].filter(String).join(' - '));
  sh.getRange(r, EQ_COL.linkFoto).setValue(folder.getUrl());
  return folder;
}
function eqPhotos_(kind, id) {
  const c = eqCfg_(kind), sh = eqSheet_(c, false), r = sh ? eqFind_(sh, id) : 0;
  if (!r) return { ok: false, error: 'Data ' + id + ' tidak ditemukan di sheet ' + c.sheet + '.' };
  const folder = eqPhotoFolder_(c, sh, r, false), row = eqRowObj_(sh, r);
  return { ok: true, folder: folder ? folder.getUrl() : null, cover: row.fotoUtama, photos: folder ? listPhotos_(folder) : [] };
}
function eqAction_(req) {
  const kind = req.kind, c = eqCfg_(kind), sh = eqSheet_(c, true);
  if (req.action === 'eq_seed') {
    if (eqRows_(sh).length) return { ok: false, error: 'Sheet ' + c.sheet + ' sudah berisi data.' };
    const rows = (Array.isArray(req.rows) ? req.rows : []).slice(0, 2000).map(d => eqClean_(d, true)).filter(o => o.id);
    if (!rows.length) return { ok: false, error: 'Tidak ada data untuk disalin.' };
    const now = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm');
    sh.getRange(2, 1, rows.length, EQ_COLS.length).setNumberFormat('@').setValues(rows.map(o => EQ_KEYS.map(k => k === 'diperbarui' ? now : (o[k] || ''))));
    return eqChanged_(kind, { ok: true, rows: eqRows_(sh) });
  }
  if (req.action === 'eq_add') {
    const o = eqClean_(req.data, true);
    if (!o.nama) return { ok: false, error: 'Nama alat wajib diisi.' };
    if (o.id && eqFind_(sh, o.id)) return { ok: false, error: 'ID ' + o.id + ' sudah dipakai.' };
    if (!o.id) {
      let max = 0;
      eqRows_(sh).forEach(x => { const m = String(x.id).match(new RegExp('^' + c.idPrefix + '(\\d+)$')); if (m) max = Math.max(max, Number(m[1])); });
      o.id = c.idPrefix + ('00' + (max + 1)).slice(-3);
    }
    const r = Math.max(sh.getLastRow(), 1) + 1;
    eqWrite_(sh, r, o);
    return eqChanged_(kind, { ok: true, row: eqRowObj_(sh, r) });
  }
  const r = eqFind_(sh, req.id);
  if (!r) return { ok: false, code: 'conflict', error: 'Data ' + req.id + ' tidak ditemukan di sheet. Muat ulang data lalu coba lagi.' };
  if (req.action === 'eq_update') {
    eqWrite_(sh, r, eqClean_(req.data, false));
    return eqChanged_(kind, { ok: true, row: eqRowObj_(sh, r) });
  }
  if (req.action === 'eq_photo_upload') {
    const folder = eqPhotoFolder_(c, sh, r, true), f = folder.createFile(photoBlob_(req));
    const caption = String(req.caption || '').trim().slice(0, 500);
    if (caption) f.setDescription(caption);
    if (!eqRowObj_(sh, r).fotoUtama) sh.getRange(r, EQ_COL.fotoUtama).setValue(f.getId());
    return eqChanged_(kind, { ok: true, photo: photoInfo_(f), row: eqRowObj_(sh, r) });
  }
  const folder = eqPhotoFolder_(c, sh, r, false);
  if (!folder) return { ok: false, error: 'Data ini belum punya foto.' };
  const f = photoInFolder_(folder, req.fileId);
  if (req.action === 'eq_photo_cover') {
    sh.getRange(r, EQ_COL.fotoUtama).setValue(f.getId());
    return eqChanged_(kind, { ok: true, row: eqRowObj_(sh, r) });
  }
  if (req.action === 'eq_photo_delete') {
    f.setTrashed(true);
    if (eqRowObj_(sh, r).fotoUtama === f.getId()) {
      const rest = listPhotos_(folder);
      sh.getRange(r, EQ_COL.fotoUtama).setValue(rest.length ? rest[0].id : '');
    }
    return eqChanged_(kind, { ok: true, row: eqRowObj_(sh, r) });
  }
  return { ok: false, error: 'Aksi tidak dikenal.' };
}

/* =========================================================
   ALAT HV TEST — sheet baru "7. ALAT HV TEST (NEW)"
   Dibuat otomatis (header + dropdown kondisi) dan diisi sekali dari sheet lama
   "7. ALAT HV TEST" lewat aksi hv_seed (sheet lama tidak diubah).
   Kolom dibaca dari judul baris 1. Baris diidentifikasi dengan nomor baris + nama alat (expect).
   ========================================================= */
const HV_SHEET = '7. ALAT HV TEST (NEW)';
const HV_SRC_SHEET = '7. ALAT HV TEST';
const HV_HEAD = { no: 'NO', nama: 'NAMA ALAT', merk: 'MEREK', tipe: 'TIPE', kondisi: 'KONDISI', tahun: 'TAHUN', lokasi: 'LOKASI',
  keterangan: 'KETERANGAN', ik: 'INSTRUKSI KERJA', linkFoto: 'LINK FOTO', fotoUtama: 'ID FOTO UTAMA', diperbarui: 'DIPERBARUI' };
const HV_EXTRA = ['linkFoto', 'fotoUtama', 'diperbarui'];
const HV_EDIT = ['nama', 'merk', 'tipe', 'kondisi', 'tahun', 'lokasi', 'keterangan', 'ik', 'ikUrl'];
const HV_KONDISI = ['NORMAL', 'ANOMALI', 'RUSAK'];

function hvSheet_(create) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(HV_SHEET);
  if (!sh && create) {
    sh = ss.insertSheet(HV_SHEET);
    const keys = Object.keys(HV_HEAD);
    sh.getRange(1, 1, 1, keys.length).setValues([keys.map(k => HV_HEAD[k])]).setFontWeight('bold').setBackground('#0b2545').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    sh.getRange(2, keys.indexOf('kondisi') + 1, sh.getMaxRows() - 1, 1)
      .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(HV_KONDISI, true).setAllowInvalid(false).build());
    sh.getRange(2, 1, sh.getMaxRows() - 1, keys.length).setWrap(true).setVerticalAlignment('top');
    sh.setColumnWidth(keys.indexOf('nama') + 1, 220); sh.setColumnWidth(keys.indexOf('lokasi') + 1, 260);
    sh.setColumnWidth(keys.indexOf('keterangan') + 1, 360); sh.setColumnWidth(keys.indexOf('ik') + 1, 280);
  }
  if (!sh) throw new Error('Sheet "' + HV_SHEET + '" belum dibuat.');
  return sh;
}
function hvPhotoRoot_() {
  const id = PropertiesService.getScriptProperties().getProperty('HV_PHOTO_FOLDER_ID');
  if (id) return DriveApp.getFolderById(id);
  const root = abPhotoRoot_(), it = root.getFoldersByName('FOTO HV TEST');
  return it.hasNext() ? it.next() : root.createFolder('FOTO HV TEST');
}
/* Peta kunci -> nomor kolom dari judul baris 1; ensure=true menambah kolom foto/diperbarui bila belum ada */
function hvCols_(sh, ensure) {
  const last = Math.max(sh.getLastColumn(), 1);
  const head = sh.getRange(1, 1, 1, last).getDisplayValues()[0].map(h => String(h).trim().toUpperCase());
  const col = {};
  Object.keys(HV_HEAD).forEach(k => { const i = head.indexOf(HV_HEAD[k]); if (i >= 0) col[k] = i + 1; });
  if (!col.nama) throw new Error('Kolom NAMA ALAT tidak ditemukan di baris 1 sheet ' + HV_SHEET + '.');
  if (ensure) {
    let next = head.reduce((m, h, i) => h ? i + 2 : m, 1);
    HV_EXTRA.forEach(k => {
      if (col[k]) return;
      sh.getRange(1, next).setValue(HV_HEAD[k]).setFontWeight('bold');
      col[k] = next++;
    });
  }
  return col;
}
function hvRows_(sh, col) {
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return [];
  const width = Math.max.apply(null, Object.keys(col).map(k => col[k]));
  const rng = sh.getRange(2, 1, lastRow - 1, width), v = rng.getDisplayValues(), rt = col.ik ? sh.getRange(2, col.ik, lastRow - 1, 1).getRichTextValues() : [];
  const out = [];
  v.forEach((r, i) => {
    const nama = String(r[col.nama - 1] || '').trim();
    if (!nama) return;
    const o = { _row: i + 2 };
    Object.keys(col).forEach(k => { o[k] = String(r[col[k] - 1] || '').trim() || null; });
    if (col.ik) {
      const t = rt[i] && rt[i][0];
      let url = t ? t.getLinkUrl() : null;
      if (!url && t) t.getRuns().some(run => { url = run.getLinkUrl(); return !!url; });
      o.ikUrl = url || (/^https?:\/\//.test(o.ik || '') ? o.ik : null);
    }
    o.fotoUrl = o.fotoUtama ? 'https://drive.google.com/thumbnail?id=' + o.fotoUtama + '&sz=w800' : null;
    out.push(o);
  });
  return out;
}
function hvGet_() {
  if (!SpreadsheetApp.getActive().getSheetByName(HV_SHEET)) return { ok: true, sheet: HV_SHEET, exists: false, rows: [], updated: null };
  const sh = hvSheet_(false), col = hvCols_(sh, false);
  return { ok: true, sheet: HV_SHEET, source: 'DATABASE ALAT BERAT UIT JBM — ' + HV_SHEET, rows: hvRows_(sh, col),
    updated: PropertiesService.getScriptProperties().getProperty('HV_UPDATED') || fileUpdated_() };
}
function hvCheckRow_(sh, col, row, expect) {
  const r = Number(row);
  if (!(r >= 2 && r <= sh.getLastRow())) throw new Error('Baris tidak valid.');
  const cur = sh.getRange(r, col.nama).getDisplayValue().trim();
  if (expect != null && cur !== String(expect).trim()) throw new Error('Baris ini sudah berubah di spreadsheet. Muat ulang data lalu coba lagi.');
  return r;
}
function hvClean_(d) {
  const o = {};
  HV_EDIT.forEach(k => {
    if (!(k in (d || {}))) return;
    let v = String(d[k] == null ? '' : d[k]).replace(/\r/g, '').split('\n').map(x => x.trim()).join('\n').trim().slice(0, 3000);
    if (/^[=+\-@]/.test(v) && k !== 'lokasi' && k !== 'keterangan') v = "'" + v;
    if (k === 'kondisi') v = v.toUpperCase();
    if (k === 'kondisi' && v && HV_KONDISI.indexOf(v) < 0) throw new Error('Kondisi harus NORMAL, ANOMALI, atau RUSAK.');
    if (k === 'ikUrl' && v && !/^https?:\/\//.test(v)) throw new Error('Link instruksi kerja harus diawali http(s)://');
    if (k === 'tahun') v = v.slice(0, 20);
    o[k] = v;
  });
  return o;
}
function hvWrite_(sh, col, r, o, cur) {
  Object.keys(o).forEach(k => {
    if (k === 'ik' || k === 'ikUrl' || !col[k]) return;
    // teks yang diawali "-" (daftar) ditulis sebagai teks biasa, bukan rumus
    const cell = sh.getRange(r, col[k]), v = o[k];
    if (/^[=+\-@]/.test(v)) cell.setNumberFormat('@');
    cell.setValue(v);
  });
  if (col.ik && ('ik' in o || 'ikUrl' in o)) {
    const text = ('ik' in o ? o.ik : (cur && cur.ik) || '') || ('ikUrl' in o ? o.ikUrl : (cur && cur.ikUrl) || '');
    const url = 'ikUrl' in o ? o.ikUrl : (cur && cur.ikUrl) || '';
    const cell = sh.getRange(r, col.ik);
    if (text && url) cell.setRichTextValue(SpreadsheetApp.newRichTextValue().setText(text).setLinkUrl(url).build());
    else cell.setValue(text);
  }
  if (col.diperbarui) sh.getRange(r, col.diperbarui).setNumberFormat('@').setValue(Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm'));
}
function hvRowObj_(sh, col, r) { return hvRows_(sh, col).filter(x => x._row === r)[0] || null; }
function hvChanged_(o) {
  if (o && o.ok) { o.updated = new Date().toISOString(); PropertiesService.getScriptProperties().setProperty('HV_UPDATED', o.updated); }
  return o;
}
function hvPhotoFolder_(sh, col, r, create) {
  const row = hvRowObj_(sh, col, r), m = String(row.linkFoto || '').match(/folders\/([\w-]+)/);
  if (m) {
    try { return DriveApp.getFolderById(m[1]); } catch (err) { throw new Error('Folder foto alat ini tidak dapat diakses oleh skrip.'); }
  }
  if (!create) return null;
  const folder = hvPhotoRoot_().createFolder([row.no && 'No ' + row.no, row.nama, row.merk].filter(String).join(' - '));
  sh.getRange(r, col.linkFoto).setValue(folder.getUrl());
  return folder;
}
function hvPhotos_(row, expect) {
  const sh = hvSheet_(false), col = hvCols_(sh, false), r = hvCheckRow_(sh, col, row, expect);
  if (!col.linkFoto) return { ok: true, folder: null, cover: null, photos: [] };
  const folder = hvPhotoFolder_(sh, col, r, false), o = hvRowObj_(sh, col, r);
  return { ok: true, folder: folder ? folder.getUrl() : null, cover: o.fotoUtama, photos: folder ? listPhotos_(folder) : [] };
}
/* Salin data dari sheet lama "7. ALAT HV TEST" ke sheet baru (hanya bila sheet baru masih kosong) */
function hvSeed_() {
  const src = SpreadsheetApp.getActive().getSheetByName(HV_SRC_SHEET);
  if (!src) return { ok: false, error: 'Sheet sumber "' + HV_SRC_SHEET + '" tidak ditemukan.' };
  const sh = hvSheet_(true), col = hvCols_(sh, true);
  if (hvRows_(sh, col).length) return { ok: false, error: 'Sheet ' + HV_SHEET + ' sudah berisi data.' };
  const rows = hvRows_(src, hvCols_(src, false));
  if (!rows.length) return { ok: false, error: 'Sheet sumber tidak berisi data.' };
  rows.forEach((o, i) => {
    const r = i + 2, d = {};
    ['no', 'nama', 'merk', 'tipe', 'kondisi', 'tahun', 'lokasi', 'keterangan', 'ik', 'ikUrl'].forEach(k => { d[k] = o[k] || ''; });
    if (d.kondisi) d.kondisi = String(d.kondisi).toUpperCase();
    if (HV_KONDISI.indexOf(d.kondisi) < 0) d.kondisi = '';
    hvWrite_(sh, col, r, d, null);
  });
  return hvChanged_({ ok: true, rows: hvRows_(sh, col) });
}
function hvAction_(req) {
  if (req.action === 'hv_seed') return hvSeed_();
  const sh = hvSheet_(true), col = hvCols_(sh, true);
  if (req.action === 'hv_add') {
    const o = hvClean_(req.data);
    if (!o.nama) return { ok: false, error: 'Nama alat wajib diisi.' };
    const rows = hvRows_(sh, col), r = (rows.length ? rows[rows.length - 1]._row : 1) + 1;
    if (col.no) o.no = String(rows.reduce((m, x) => Math.max(m, Number(x.no) || 0), 0) + 1);
    if (col.kondisi) sh.getRange(r, col.kondisi).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(HV_KONDISI, true).build());
    hvWrite_(sh, col, r, o, null);
    return hvChanged_({ ok: true, row: hvRowObj_(sh, col, r) });
  }
  const r = hvCheckRow_(sh, col, req.row, req.expect);
  if (req.action === 'hv_update') {
    hvWrite_(sh, col, r, hvClean_(req.data), hvRowObj_(sh, col, r));
    return hvChanged_({ ok: true, row: hvRowObj_(sh, col, r) });
  }
  if (req.action === 'hv_photo_upload') {
    const folder = hvPhotoFolder_(sh, col, r, true), f = folder.createFile(photoBlob_(req));
    if (!hvRowObj_(sh, col, r).fotoUtama) sh.getRange(r, col.fotoUtama).setValue(f.getId());
    return hvChanged_({ ok: true, photo: photoInfo_(f), row: hvRowObj_(sh, col, r) });
  }
  const folder = hvPhotoFolder_(sh, col, r, false);
  if (!folder) return { ok: false, error: 'Alat ini belum punya foto.' };
  const f = photoInFolder_(folder, req.fileId);
  if (req.action === 'hv_photo_cover') {
    sh.getRange(r, col.fotoUtama).setValue(f.getId());
    return hvChanged_({ ok: true, row: hvRowObj_(sh, col, r) });
  }
  if (req.action === 'hv_photo_delete') {
    f.setTrashed(true);
    if (hvRowObj_(sh, col, r).fotoUtama === f.getId()) {
      const rest = listPhotos_(folder);
      sh.getRange(r, col.fotoUtama).setValue(rest.length ? rest[0].id : '');
    }
    return hvChanged_({ ok: true, row: hvRowObj_(sh, col, r) });
  }
  return { ok: false, error: 'Aksi tidak dikenal.' };
}

/* =========================================================
   MENU AO (section RKAU) — doPost action 'ao_get'. Tanpa token yang benar, semua nilai rupiah
   diganti angka pengganti (aoMask_) sehingga nilai asli tidak pernah sampai ke browser.
   Spreadsheet RKAU dibaca dengan akses pemilik script, jadi spreadsheet boleh "Restricted".
   ========================================================= */
const AO_SPREADSHEET_ID = '1RpPBoPXkaPu98nO41LXEuttQi8YkP3AO6xSPRmg-0M0';
const AO_SHEET = 'MONITORING AO';
const AO_PAGU_SHEET = 'PROGRES PAGU';

function aoGet_() {
  const ss = SpreadsheetApp.openById(AO_SPREADSHEET_ID);
  const sh = ss.getSheetByName(AO_SHEET);
  if (!sh) throw new Error('Sheet "' + AO_SHEET + '" tidak ditemukan.');
  const rows = [];
  sh.getDataRange().getValues().forEach(function (v) {
    const isNum = function (x) { return typeof x === 'number'; };
    if (!(isNum(v[0]) || (v[2] && (isNum(v[3]) || isNum(v[4]))))) return; // lewati baris judul
    if (!v[1] && !v[2]) return;
    rows.push({ no: v[0] === '' ? null : v[0], proker: v[1], judul: v[2], rab: v[3] === '' ? null : v[3], kontrak: v[4] === '' ? null : v[4],
      status: v[5], progres: v[6] === '' ? null : v[6], noKontrak: v[8] || '' });
  });
  return { ok: true, sheet: AO_SHEET, rows: rows, pagu: aoPagu_(ss), loaded: new Date().toISOString() };
}

function aoPagu_(ss) {
  const sh = ss.getSheetByName(AO_PAGU_SHEET);
  if (!sh) return [];
  const vals = sh.getDataRange().getValues();
  let hi = vals.findIndex(function (r) { return r.some(function (c) { return String(c).trim().toUpperCase() === 'PAGU'; }); });
  if (hi < 0) hi = 0;
  const cols = vals[hi].map(function (c) { return String(c || '').trim(); });
  const up = cols.map(function (c) { return c.toUpperCase(); });
  const si = up.indexOf('SISA') >= 0 ? up.indexOf('SISA') : cols.length;
  const out = [];
  vals.slice(hi + 1).forEach(function (c) {
    if (typeof c[0] !== 'number' || !c[1]) return;
    const rincian = [];
    for (let k = 4; k < si; k++) if (cols[k] && typeof c[k] === 'number' && c[k]) rincian.push({ pekerjaan: cols[k], nilai: c[k] });
    out.push({ no: c[0], program: String(c[1]).trim(), pagu: c[2], realisasi: c[3], rincian: rincian });
  });
  return out;
}

/* Ganti semua nilai rupiah & nomor kontrak dengan pengganti: 1 = ada nilai, null/0/'' = kosong.
   Realisasi pagu diganti persentase (realisasi/pagu) agar progres penyerapan tetap tampil. */
function aoMask_(o) {
  const has = function (x) { return typeof x === 'number' && x !== 0; };
  o.rows.forEach(function (r) { r.rab = has(r.rab) ? 1 : null; r.kontrak = has(r.kontrak) ? 1 : null; r.noKontrak = r.noKontrak ? '1' : ''; });
  let tp = 0, tr = 0;
  o.pagu.forEach(function (r) {
    const p = Number(r.pagu) || 0, re = Number(r.realisasi) || 0;
    tp += p; tr += re;
    r.pagu = p ? 1 : 0;
    r.realisasi = p ? Math.round(re / p * 10000) / 10000 : 0;
    r.rincian = r.rincian.map(function (x) { return { pekerjaan: x.pekerjaan, nilai: 1 }; });
  });
  o.paguPct = tp ? Math.round(tr / tp * 10000) / 10000 : 0;
  o.masked = true;
  return o;
}

/* =========================================================
   TOWER EMERGENCY — baca live spreadsheet DATA TOWER EMERGENCY (baca saja)
   Tabel tiap sheet diambil dari tampilan htmlview (sama seperti tools/sheet_tower_to_js.py)
   agar sel gabungan NAMA KONTAINER & foto di dalam sel terbaca seperti di Google Sheets.
   Dashboard mem-parsing tabelnya sendiri. Spreadsheet harus "Anyone with the link – Viewer".
   ========================================================= */
const TE_SHEET_ID = '1P92IKcPwqLltC4sY_L3BcezIYiuwA0qKnGX6McyZ-6Y';
// [gid cadangan, nama tab]. Tab dicari berdasarkan NAMA lebih dulu (gid berubah bila tab dibuat ulang).
const TE_SHEETS = [['921593795', 'LINDSEY BANGIL'], ['1287518963', 'TS BABAT'], ['1567974116', 'LINDSEY PACITAN'],
  ['1033846467', 'TS TANDES'], ['819924374', 'TS TANAH LOT'], ['865271373', 'SBB KEBONAGUNG']];
const TE_CACHE_SEC = 50;
const teNorm_ = s => String(s || '').toUpperCase().replace(/\s+/g, ' ').trim();

// Peta nama tab -> gid dari spreadsheet Tower Emergency (cache 10 menit)
function teTabs_(cache) {
  const hit = cache.get('te_tabs');
  if (hit) { try { return JSON.parse(hit); } catch (err) { } }
  const map = {};
  try {
    SpreadsheetApp.openById(TE_SHEET_ID).getSheets().forEach(sh => { map[teNorm_(sh.getName())] = String(sh.getSheetId()); });
    cache.put('te_tabs', JSON.stringify(map), 600);
  } catch (err) { /* tidak bisa membuka: pakai gid cadangan */ }
  return map;
}

function teLive_() {
  const cache = CacheService.getScriptCache();
  const tabs = teTabs_(cache), haveTabs = Object.keys(tabs).length > 0;
  const list = TE_SHEETS.map(([g, name]) => ({ name: name, gid: tabs[teNorm_(name)] || g, found: !haveTabs || !!tabs[teNorm_(name)] }));
  const out = {}, todo = [];
  list.forEach(t => {
    const hit = teCacheGet_(cache, 'te_' + t.gid);
    if (hit) out[t.name] = { gid: t.gid, name: t.name, html: hit, cached: true }; else todo.push(t);
  });
  if (todo.length) {
    const res = UrlFetchApp.fetchAll(todo.map(t => ({
      url: 'https://docs.google.com/spreadsheets/d/' + TE_SHEET_ID + '/htmlview/sheet?headers=false&gid=' + t.gid,
      muteHttpExceptions: true, followRedirects: true
    })));
    res.forEach((r, i) => {
      const t = todo[i], code = r.getResponseCode();
      const miss = !t.found ? ' — tab "' + t.name + '" tidak ditemukan; tab yang ada: ' + Object.keys(tabs).join(', ') : '';
      if (code !== 200) { out[t.name] = { gid: t.gid, name: t.name, error: 'HTTP ' + code + ' (gid ' + t.gid + ')' + miss }; return; }
      const html = teSlim_(r.getContentText('UTF-8'));
      if (!/<tr/i.test(html)) { out[t.name] = { gid: t.gid, name: t.name, error: 'Tabel tidak ditemukan (cek akses link spreadsheet)' + miss }; return; }
      teCachePut_(cache, 'te_' + t.gid, html);
      out[t.name] = { gid: t.gid, name: t.name, html: html };
    });
  }
  return { ok: true, sheetId: TE_SHEET_ID, fetched: new Date().toISOString(), sheets: list.map(t => out[t.name]) };
}

// Ambil tabelnya saja dan buang atribut gaya agar respons kecil
function teSlim_(html) {
  const a = html.search(/<table/i), b = html.toLowerCase().lastIndexOf('</table>');
  if (a >= 0 && b > a) html = html.slice(a, b + 8);
  return html.replace(/\s(style|dir|id)="[^"]*"/g, '').replace(/\sclass="s\d+(?:\s+softmerge)?"/g, '');
}

// Cache dibatasi 100 KB per kunci: simpan terkompresi & dipecah
function teCachePut_(cache, key, text) {
  try {
    const b64 = Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(text, 'text/plain')).getBytes());
    const parts = {}, n = Math.ceil(b64.length / 90000);
    for (let i = 0; i < n; i++) parts[key + '_' + i] = b64.slice(i * 90000, (i + 1) * 90000);
    parts[key] = String(n);
    cache.putAll(parts, TE_CACHE_SEC);
  } catch (err) { /* cache gagal: abaikan */ }
}
function teCacheGet_(cache, key) {
  try {
    const n = Number(cache.get(key)); if (!n) return null;
    const keys = []; for (let i = 0; i < n; i++) keys.push(key + '_' + i);
    const got = cache.getAll(keys); let b64 = '';
    for (let i = 0; i < n; i++) { if (!got[keys[i]]) return null; b64 += got[keys[i]]; }
    return Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(b64), 'application/x-gzip')).getDataAsString('UTF-8');
  } catch (err) { return null; }
}

/* =========================================================
   USULAN TINDAK LANJUT ANOMALI ALAT UJI (menu Anomali Alat Uji)
   Sheet "USULAN ANOMALI ALAT UJI (NEW)" dibuat otomatis. Satu baris per laporan anomali yang diusulkan
   (dicocokkan lewat KUNCI DATA = ID alat|tgl anomali|no). Kolom info alat hanya salinan agar mudah dibaca di sheet.
   GET  ?action=au_usulan                     -> { ok, kind:'au', rows:[{key, jenis, catatan, at, diperbarui}] }
   POST action 'au_set' + items:[{key, jenis:'perbaikan'|'pengadaan'|null, catatan, info:{...}}]  (null = hapus)
   ========================================================= */
const AU_SHEET = 'USULAN ANOMALI ALAT UJI (NEW)';
const AU_COLS = [['key', 'KUNCI DATA'], ['jenis', 'JENIS USULAN'], ['catatan', 'CATATAN USULAN'], ['at', 'TANGGAL DIUSULKAN'], ['diperbarui', 'DIPERBARUI'],
  ['prioritas', 'PRIORITAS'], ['id', 'ID ALAT'], ['nama', 'NAMA ALAT'], ['merk', 'MERK / TYPE'], ['sn', 'SERIAL NUMBER'], ['upt', 'UPT'], ['ultg', 'ULTG'], ['gi', 'GARDU INDUK'],
  ['tgl', 'TGL. ANOMALI'], ['anomali', 'ANOMALI / KERUSAKAN'], ['kesimpulan', 'KESIMPULAN'], ['status', 'STATUS VERIFIKASI']];
const AU_JENIS = { perbaikan: 'Perbaikan', pengadaan: 'Pengadaan' };

function auSheet_(create) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(AU_SHEET);
  if (!sh && create) {
    sh = ss.insertSheet(AU_SHEET);
    sh.getRange(1, 1, 1, AU_COLS.length).setValues([AU_COLS.map(c => c[1])]).setFontWeight('bold').setBackground('#0b2545').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    sh.getRange(2, 1, sh.getMaxRows() - 1, AU_COLS.length).setNumberFormat('@');
    sh.getRange(2, 2, sh.getMaxRows() - 1, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['Perbaikan', 'Pengadaan'], true).setAllowInvalid(false).build());
    sh.autoResizeColumns(1, AU_COLS.length);
  }
  return sh;
}
function auRows_(sh) {
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 5).getDisplayValues().map((r, i) => ({ _row: i + 2, key: String(r[0]).trim(),
    jenis: /pengadaan/i.test(r[1]) ? 'pengadaan' : /perbaikan/i.test(r[1]) ? 'perbaikan' : '', catatan: String(r[2]).trim().replace(/^'(?=[=+\-@])/, ''), at: String(r[3]).trim(), diperbarui: String(r[4]).trim() }))
    .filter(x => x.key && x.jenis);
}
function auGet_() {
  const sh = auSheet_(false);
  return { ok: true, kind: 'au', sheet: AU_SHEET, exists: !!sh, rows: auRows_(sh).map(x => ({ key: x.key, jenis: x.jenis, catatan: x.catatan, at: x.at, diperbarui: x.diperbarui })),
    updated: PropertiesService.getScriptProperties().getProperty('AU_UPDATED') || null };
}
function auTxt_(v, max) {
  let s = String(v == null ? '' : v).replace(/\r/g, '').replace(/\s+/g, ' ').trim().slice(0, max || 300);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}
function auSet_(req) {
  const items = (Array.isArray(req.items) ? req.items : []).slice(0, 1000);
  if (!items.length) return { ok: false, error: 'Tidak ada usulan yang dikirim.' };
  const sh = auSheet_(true), now = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm'), today = now.slice(0, 10);
  const idx = {}; auRows_(sh).forEach(x => { idx[x.key] = x._row; });
  // baris kosong (bukan hanya yang jenisnya valid) juga dicari agar kunci tidak ganda
  if (sh.getLastRow() >= 2) sh.getRange(2, 1, sh.getLastRow() - 1, 1).getDisplayValues().forEach((r, i) => { const k = String(r[0]).trim(); if (k && !idx[k]) idx[k] = i + 2; });
  const del = [];
  items.forEach(it => {
    const key = auTxt_(it.key, 120).replace(/^'/, '');
    if (!key) return;
    const r = idx[key];
    if (!it.jenis) { if (r) del.push(r); return; }
    if (!AU_JENIS[it.jenis]) throw new Error('Jenis usulan tidak valid: ' + it.jenis);
    const inf = it.info || {};
    const vals = { key: key, jenis: AU_JENIS[it.jenis], catatan: auTxt_(it.catatan, 300), diperbarui: now,
      prioritas: auTxt_(inf.prioritas, 40), id: auTxt_(inf.id, 40), nama: auTxt_(inf.nama, 120), merk: auTxt_(inf.merk, 80), sn: auTxt_(inf.sn, 60), upt: auTxt_(inf.upt, 60),
      ultg: auTxt_(inf.ultg, 80), gi: auTxt_(inf.gi, 80), tgl: auTxt_(inf.tgl, 20), anomali: auTxt_(inf.anomali, 300), kesimpulan: auTxt_(inf.kesimpulan, 300), status: auTxt_(inf.status, 40) };
    const row = r || Math.max(sh.getLastRow(), 1) + 1;
    if (!r) { vals.at = today; idx[key] = row; }
    AU_COLS.forEach((c, j) => { if (c[0] in vals) sh.getRange(row, j + 1).setNumberFormat('@').setValue(vals[c[0]]); });
  });
  del.sort((a, b) => b - a).forEach(r => sh.deleteRow(r));
  const updated = new Date().toISOString();
  PropertiesService.getScriptProperties().setProperty('AU_UPDATED', updated);
  const out = auGet_(); out.updated = updated;
  return out;
}

/* =========================================================
   INSPEKSI ASET / MTU (AHI) TRAFO MOBILE — unggahan export "Monitoring AHI"
   Sheet "TRAFO MOBILE AHI (NEW)" dibuat otomatis; setiap unggahan menggantikan seluruh isinya.
   GET  ?action=ahi          -> { ok, kind:'ahi', per, source, aset:[{komponen, tid, jenis, ...}] }
   POST action 'ahi_set' + per, source, aset:[...]   (hanya bay TRF MOBILE; sudah disaring di dashboard)
   ========================================================= */
const AHI_SHEET = 'TRAFO MOBILE AHI (NEW)';
const AHI_COLS = [['komponen', 'KATEGORI'], ['tid', 'TECHIDENTNO'], ['jenis', 'JENIS ASET'], ['merk', 'MERK'], ['sn', 'SERIAL NUMBER'], ['fasa', 'FASA'], ['status', 'STATUS'], ['fungsi', 'FUNGSI'],
  ['tipe', 'TIPE'], ['kv', 'TEGANGAN'], ['buat', 'TAHUN BUAT'], ['ops', 'TAHUN OPERASI'], ['upt', 'UPT'], ['ultg', 'ULTG'], ['gi', 'GARDU INDUK'], ['bay', 'BAY'], ['tempat', 'PENEMPATAN'],
  ['ahi', 'AHI'], ['pemicu', 'PARAMETER PEMICU'], ['mutu', 'KUALITAS DATA'], ['per', 'TANGGAL EXPORT'], ['source', 'NAMA FILE']];
const AHI_KAT = ['MOBILE POWER TRANSFORMER', 'MOBILE SWITCHGEAR', 'MOBILE CUBICLE'];

function ahiGet_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(AHI_SHEET);
  const out = { ok: true, kind: 'ahi', per: '', source: '', aset: [] };
  if (!sh || sh.getLastRow() < 2) return out;
  sh.getRange(2, 1, sh.getLastRow() - 1, AHI_COLS.length).getDisplayValues().forEach(r => {
    const a = {};
    AHI_COLS.forEach((c, j) => { a[c[0]] = String(r[j]).trim().replace(/^'(?=[=+\-@])/, ''); });
    if (AHI_KAT.indexOf(a.komponen) < 0 || !a.jenis) return;
    out.per = out.per || a.per; out.source = out.source || a.source;
    delete a.per; delete a.source;
    out.aset.push(a);
  });
  return out;
}
function ahiSet_(req) {
  const aset = Array.isArray(req.aset) ? req.aset : [];
  if (!aset.length) return { ok: false, error: 'Tidak ada data AHI yang dikirim.' };
  if (aset.length > 5000) return { ok: false, error: 'Jumlah aset terlalu banyak. Pastikan hanya bay TRF MOBILE yang dikirim.' };
  const per = /^\d{4}-\d{2}-\d{2}$/.test(String(req.per || '')) ? req.per : '', source = auTxt_(req.source, 200);
  const vals = aset.map(a => {
    if (!a || AHI_KAT.indexOf(a.komponen) < 0 || !/^TRF MOBILE/i.test(String(a.bay || ''))) throw new Error('Data AHI tidak valid.');
    return AHI_COLS.map(c => c[0] === 'per' ? per : c[0] === 'source' ? source : auTxt_(a[c[0]], 300));
  });
  const ss = SpreadsheetApp.getActive(), n = AHI_COLS.length;
  let sh = ss.getSheetByName(AHI_SHEET);
  if (!sh) {
    sh = ss.insertSheet(AHI_SHEET);
    sh.setFrozenRows(1);
  }
  sh.getRange(1, 1, 1, n).setValues([AHI_COLS.map(c => c[1])]).setFontWeight('bold').setBackground('#0b2545').setFontColor('#ffffff');
  if (sh.getMaxRows() < vals.length + 1) sh.insertRowsAfter(sh.getMaxRows(), vals.length + 1 - sh.getMaxRows());
  const old = sh.getLastRow() - 1;
  sh.getRange(2, 1, vals.length, n).setNumberFormat('@').setValues(vals); // format teks dulu agar Techidentno 20 digit tidak dibulatkan
  if (old > vals.length) sh.getRange(vals.length + 2, 1, old - vals.length, n).clearContent();
  SpreadsheetApp.flush();
  return ahiGet_();
}
