"""Export "Monitoring AHI" semua jenis aset (.xlsx / .xlsx.xls) -> data/trafo-mobile-ahi.js (menu Trafo Mobile)

Pemakaian:
    python3 tools/xlsx_ahi_to_js.py "Monitoring-AHI_-_2026-12-31.xlsx.xls"

- Hanya baris dengan Bay "TRF MOBILE 150/20KV" (termasuk bay incoming "(INC)") yang diambil.
- Kategori: Power Transformer & Mobile Power Transformer -> MOBILE POWER TRANSFORMER, Cubicle -> MOBILE CUBICLE,
  jenis aset lain -> MOBILE SWITCHGEAR.
"""
import collections, datetime, json, os, re, sys
import openpyxl

OUT = "data/trafo-mobile-ahi.js"
BLN = {b: i for i, b in enumerate("januari februari maret april mei juni juli agustus september oktober november desember".split(), 1)}
KOL = {"tid": "Techidentno", "jenis": "Jenis Aset", "merk": "Merk", "sn": "Serial ID", "fasa": "Phasa", "status": "Status Asset", "fungsi": "Fungsi", "tipe": "Tipe Aset",
       "kv": "Tegangan", "buat": "Tahun Buat", "ops": "Tahun Operasi", "upt": "Unit Pelaksana", "ultg": "Ultg", "gi": "Gardu Induk", "bay": "Bay",
       "tempat": "Penempatan", "ahi": "AHI", "pemicu": "Parameter Pemicu", "mutu": "Kualitas Data"}


def txt(v):
    s = re.sub(r"\s+", " ", str(v if v is not None else "")).strip()
    s = re.sub(r"^(-?\d+)\.0$", r"\1", s)
    return "" if s.upper() in ("-", "—", "NO DATA", "NA") else s


def kategori(jenis):
    if re.search(r"power transformer", jenis, re.I): return "MOBILE POWER TRANSFORMER"
    if re.search(r"cubicle|kubikel", jenis, re.I): return "MOBILE CUBICLE"
    return "MOBILE SWITCHGEAR"


def main(path):
    head, per, aset, seen = None, "", [], set()
    with open(path, "rb") as f:  # lewat file object: ekstensi .xls pada export sebenarnya berisi .xlsx
        ws = openpyxl.load_workbook(f, read_only=True, data_only=True).worksheets[0]
        for r in ws.iter_rows(values_only=True):
            if head is None:
                v = [txt(c) for c in r]
                for c in v:
                    m = re.search(r"(\d{1,2}) ([A-Za-z]+) (\d{4})", c)
                    if m and m[2].lower() in BLN and not per: per = f"{m[3]}-{BLN[m[2].lower()]:02d}-{int(m[1]):02d}"
                if "Jenis Aset" in v and "Bay" in v:
                    head = {n: j for j, n in enumerate(v) if n}
                    miss = [k for k in KOL.values() if k not in head]
                    if miss: raise SystemExit(f"Kolom tidak ditemukan: {miss}")
                continue
            if len(r) <= head["Bay"] or not re.match(r"TRF MOBILE 150/20 ?KV", str(r[head["Bay"]] or ""), re.I): continue
            a = {k: txt(r[head[c]]) if head[c] < len(r) else "" for k, c in KOL.items()}
            a = {"komponen": kategori(a["jenis"]), **a}
            key = tuple(a.values())
            if key in seen: continue  # baris yang persis sama
            seen.add(key); aset.append(a)
    if head is None: raise SystemExit("Header 'Jenis Aset' / 'Bay' tidak ditemukan.")
    doc = {"per": per or datetime.date.today().isoformat(), "source": os.path.basename(path), "aset": aset}
    with open(OUT, "w", encoding="utf-8") as f:
        f.write("/* Dibuat otomatis oleh tools/xlsx_ahi_to_js.py dari export Monitoring AHI (bay TRF MOBILE 150/20KV). */\nwindow.TRAFO_AHI = ")
        json.dump(doc, f, ensure_ascii=False, separators=(",", ":")); f.write(";\n")
    for k, n in collections.Counter(a["komponen"] for a in aset).items(): print(f"{k}: {n}")
    print(f"{len(aset)} aset (export {per}) -> {OUT}")


if __name__ == "__main__":
    if len(sys.argv) < 2: raise SystemExit(__doc__)
    main(sys.argv[1])
