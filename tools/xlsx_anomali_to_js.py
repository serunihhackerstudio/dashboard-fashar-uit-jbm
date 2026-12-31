"""Export SIMANJI "DATA ANOMALI ALAT UJI" (.xlsx) -> data/anomali-alat-uji.js

Pemakaian:
    python3 tools/xlsx_anomali_to_js.py "DATA_ANOMALI_ALAT_UJI_31-12-2026.xlsx"

Struktur file (2 baris judul, sel gabungan):
  No | Identitas Peralatan (ID Alat, Nama Alat, Merk, Type, Serial Number, UPT, ULTG, Gardu Induk)
     | Data Anomali (Tgl. Anomali, Anomali / Kerusakan, Kronologi, Mitigasi, Kesimpulan)
     | Kondisi (Sebelum, Sesudah) | Status Verifikasi
     | Evaluasi Fashar (Kode Evaluasi, Issue, Prioritas, Tindak Lanjut, Catatan)
Baris "Ringkasan:" dan catatan kaki di akhir tabel tidak ikut dihitung.
"""
import datetime, json, os, re, sys

import openpyxl

KEYS = ["no", "id", "nama", "merk", "tipe", "sn", "upt", "ultg", "gi", "tgl", "anomali", "kronologi", "mitigasi", "kesimpulan",
        "sebelum", "sesudah", "status", "kode", "issue", "prioritas", "tindak", "catatan"]
# judul kolom baris ke-2 (atau ke-1 untuk sel gabungan vertikal) -> kunci
HEAD = {"NO": "no", "ID ALAT": "id", "NAMA ALAT": "nama", "MERK": "merk", "TYPE": "tipe", "SERIAL NUMBER": "sn", "UPT": "upt", "ULTG": "ultg",
        "GARDU INDUK": "gi", "TGL. ANOMALI": "tgl", "ANOMALI / KERUSAKAN": "anomali", "KRONOLOGI": "kronologi", "MITIGASI": "mitigasi",
        "KESIMPULAN": "kesimpulan", "SEBELUM": "sebelum", "SESUDAH": "sesudah", "STATUS VERIFIKASI": "status", "KODE EVALUASI": "kode",
        "ISSUE": "issue", "PRIORITAS": "prioritas", "TINDAK LANJUT": "tindak", "CATATAN": "catatan"}


def cell_text(c):
    v = c.value
    if v is None: return ""
    if isinstance(v, datetime.datetime): return v.date().isoformat()
    if isinstance(v, datetime.date): return v.isoformat()
    if isinstance(v, (int, float)) and "%" in (c.number_format or ""):  # mis. 0.5 berformat 0% -> "50%"
        return f"{round(v * 100)}%"
    if isinstance(v, float) and v.is_integer(): v = int(v)
    s = re.sub(r"[ \t]+", " ", str(v).replace("\r", "").replace("\xa0", " ")).strip()
    return "" if s == "-" else s


def main(path, out="data/anomali-alat-uji.js"):
    ws = openpyxl.load_workbook(path, data_only=True).worksheets[0]
    # petakan kolom dari 2 baris judul
    col = {}
    for c in range(1, ws.max_column + 1):
        for r in (2, 1):
            h = str(ws.cell(r, c).value or "").strip().upper()
            if h in HEAD and HEAD[h] not in col: col[HEAD[h]] = c; break
    missing = [k for k in KEYS if k not in col]
    if missing: raise SystemExit(f"Kolom tidak ditemukan: {missing}")
    rows, ringkasan = [], ""
    for r in range(3, ws.max_row + 1):
        first = str(ws.cell(r, 1).value or "").strip()
        if first.lower().startswith("ringkasan"):
            ringkasan = " · ".join(cell_text(ws.cell(r, c)) for c in range(1, ws.max_column + 1) if cell_text(ws.cell(r, c)))
            continue
        o = {k: cell_text(ws.cell(r, col[k])) for k in KEYS}
        if not o["id"] and not o["anomali"]: continue  # baris kosong / catatan kaki
        o["no"] = int(o["no"]) if str(o["no"]).isdigit() else len(rows) + 1
        o["issue"] = o["issue"].upper()
        rows.append(o)
    m = re.search(r"(\d{1,2})[-_.](\d{1,2})[-_.](\d{4})", os.path.basename(path))
    per = f"{m.group(3)}-{int(m.group(2)):02d}-{int(m.group(1)):02d}" if m else datetime.date.today().isoformat()
    doc = {"source": os.path.basename(path), "sistem": "SIMANJI", "per": per, "generated": datetime.date.today().isoformat(), "ringkasan": ringkasan, "rows": rows}
    with open(out, "w", encoding="utf-8") as f:
        f.write("/* Dibuat otomatis oleh tools/xlsx_anomali_to_js.py dari export SIMANJI (DATA ANOMALI ALAT UJI). */\n")
        f.write("window.ANOMALI_ALAT_UJI = "); json.dump(doc, f, ensure_ascii=False, separators=(",", ":")); f.write(";\n")
    print(f"{len(rows)} anomali (per {per}) -> {out}" + (f" | {ringkasan}" if ringkasan else ""))


if __name__ == "__main__":
    if len(sys.argv) < 2: raise SystemExit(__doc__)
    main(sys.argv[1])
