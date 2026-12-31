"""Export "Monitoring AHI Per Jenis Asset" (.xlsx) -> data/trafo-mobile-ahi.js (menu Trafo Mobile)

Pemakaian (boleh satu atau beberapa file; satu file biasanya berisi satu jenis asset):
    python3 tools/xlsx_ahi_to_js.py "Monitoring_AHI_Power_Transformer.xlsx" ["Monitoring_AHI_Cubicle.xlsx" ...]

- Hanya baris dengan Bay "TRF MOBILE ..." yang diambil.
- Kategori: Power Transformer -> MOBILE POWER TRANSFORMER, Cubicle -> MOBILE CUBICLE, jenis lain -> MOBILE SWITCHGEAR.
- Jenis asset yang ada di file baru menggantikan data lama jenis itu; jenis asset lain di data lama dipertahankan.
- Kolom pengujian berbeda tiap jenis asset, jadi dibaca dari header: baris 1 = nama pengujian, baris 2 = parameter, lalu
  "Health Index <pengujian>" dan "Tanggal Inspeksi Terakhir <pengujian>".
"""
import datetime, json, os, re, sys
import openpyxl

OUT = "data/trafo-mobile-ahi.js"
BLN = {b: i for i, b in enumerate("januari februari maret april mei juni juli agustus september oktober november desember".split(), 1)}
HI, TG = "Health Index ", "Tanggal Inspeksi Terakhir "


def txt(v):
    if isinstance(v, (datetime.datetime, datetime.date)): return v.strftime("%Y-%m-%d")
    s = re.sub(r"\s+", " ", str(v if v is not None else "")).strip()
    s = re.sub(r"^(-?\d+)\.0+$", r"\1", s)
    return "" if s in ("-", "—") else s


def tgl(s):
    m = re.search(r"(\d{1,2}) ([A-Za-z]+) (\d{4})", s)
    if m and m[2].lower() in BLN: return f"{m[3]}-{BLN[m[2].lower()]:02d}-{int(m[1]):02d}"
    return s[:10] if re.match(r"\d{4}-\d\d-\d\d", s) else ""


def kategori(jenis):
    if re.search(r"power transformer", jenis, re.I): return "MOBILE POWER TRANSFORMER"
    if re.search(r"cubicle|kubikel", jenis, re.I): return "MOBILE CUBICLE"
    return "MOBILE SWITCHGEAR"


def baca(path):
    ws = openpyxl.load_workbook(path, data_only=True).worksheets[0]
    R = [[txt(c) for c in r] for r in ws.iter_rows(values_only=True)]
    h = next((i for i, r in enumerate(R) if "Jenis Asset" in r and "Bay" in r), None)
    if h is None: raise SystemExit(f"{path}: header 'Jenis Asset' / 'Bay' tidak ditemukan.")
    unduh = next((tgl(c) for r in R[:h] for c in r if tgl(c)), "")
    top, sub = R[h], R[h + 1]
    col = {n: j for j, n in enumerate(top) if n and not sub[j]}
    grup, cur = [], None  # [(nama, [(parameter, kolom)])]
    for j in range(len(top)):
        if top[j]: cur = (top[j], []) if sub[j] else None; grup += [cur] if cur else []
        if cur and sub[j]: cur[1].append((sub[j], j))
    jenis, aset = {}, []
    for r in R[h + 2:]:
        g = lambda n: r[col[n]] if n in col else ""
        if not r[0].isdigit() or not g("Jenis Asset"): continue
        J = jenis.setdefault(g("Jenis Asset"), {"jenis": g("Jenis Asset"), "komponen": kategori(g("Jenis Asset")), "per": unduh, "baris": 0, "mobile": 0, "source": os.path.basename(path)})
        J["baris"] += 1
        if not re.search(r"\bMOBILE\b", g("Bay"), re.I): continue
        J["mobile"] += 1
        uji, kosong = [], []
        for nama, ps in grup:
            p = [[n, r[j]] for n, j in ps if r[j]]
            hi, t = g(HI + nama), tgl(g(TG + nama))
            if p or hi or t: uji.append({"nama": nama, "hi": hi, "tgl": t, "p": p})
            else: kosong.append(nama)
        aset.append({"tid": g("Techidentno"), "jenis": g("Jenis Asset"), "komponen": J["komponen"], "merk": g("Merk"), "tipe": g("Tipe"), "fasa": g("Phasa"),
                     "status": g("Status"), "tahun": g("Tahun Buat"), "upt": g("Unit Pelaksana"), "ultg": g("ULTG"), "gi": g("Gardu Induk"), "bay": g("Bay"),
                     "penempatan": g("Penempatan"), "ahi": g("AHI"), "uji": uji, "kosong": kosong})
    return jenis, aset


def main(paths):
    lama = {"jenis": [], "aset": []}
    if os.path.exists(OUT):
        s = open(OUT, encoding="utf-8").read(); lama = json.loads(s[s.index("= ") + 2:].rstrip().rstrip(";"))
    J, A = {x["jenis"]: x for x in lama["jenis"]}, lama["aset"]
    for p in paths:
        j, a = baca(p)
        A = [x for x in A if x["jenis"] not in j] + a; J.update(j)
        for x in j.values(): print(f"{x['jenis']}: {x['baris']} baris, {x['mobile']} trafo mobile -> {x['komponen']}")
    doc = {"per": max((x["per"] for x in J.values()), default=""), "jenis": sorted(J.values(), key=lambda x: x["jenis"]), "aset": A}
    with open(OUT, "w", encoding="utf-8") as f:
        f.write("/* Dibuat otomatis oleh tools/xlsx_ahi_to_js.py dari export Monitoring AHI Per Jenis Asset. */\nwindow.TRAFO_AHI = ")
        json.dump(doc, f, ensure_ascii=False, separators=(",", ":")); f.write(";\n")
    print(f"{len(A)} aset mobile -> {OUT}")


if __name__ == "__main__":
    if len(sys.argv) < 2: raise SystemExit(__doc__)
    main(sys.argv[1:])
