"""Export "Data Pemeriksaan" alat (XML Spreadsheet 2003, .xls) -> data/inspeksi-alat.js

Pemakaian:
    python3 tools/xls_inspeksi_to_js.py "Data_Pemeriksaan_Semua_ULTG_Semua_Bulan_Semua_Tahun.xls"

Sheet yang dibaca:
  - "Rekap": No, UPT, ULTG, Total Alat, Jan (%) .. Des (%)  -> persentase alat diperiksa per bulan
  - "Pemeriksaan per Peralatan": No, ID Alat, UPT, ULTG, GI, Nama Alat, Kategori, Merk, Type, Status (Sudah/Belum),
    Tanggal Periksa, Kebersihan, Kelengkapan, Fungsi, Keterangan  -> satu baris per pemeriksaan
    (alat yang belum pernah diperiksa muncul satu baris dengan Status "Belum")
Data disimpan ringkas: daftar alat unik + daftar pemeriksaan [indeks alat, tanggal, kebersihan, kelengkapan, fungsi, keterangan].
"""
import datetime, json, os, re, sys
import xml.etree.ElementTree as ET

NS = {"ss": "urn:schemas-microsoft-com:office:spreadsheet"}
A = "{urn:schemas-microsoft-com:office:spreadsheet}"


def read_sheets(path):
    raw = open(path, "rb").read()
    if b"<!DOCTYPE" in raw[:2000] or b"<!ENTITY" in raw: raise SystemExit("File berisi DOCTYPE/ENTITY — ditolak.")
    root = ET.fromstring(raw)
    out = {}
    for ws in root.findall("ss:Worksheet", NS):
        rows = []
        for r in ws.findall(".//ss:Row", NS):
            row = []
            for c in r.findall("ss:Cell", NS):
                if c.get(A + "Index"):
                    while len(row) < int(c.get(A + "Index")) - 1: row.append("")
                d = c.find("ss:Data", NS)
                row.append(re.sub(r"\s+", " ", "".join(d.itertext())).strip() if d is not None else "")
                if c.get(A + "MergeAcross"): row.extend([""] * int(c.get(A + "MergeAcross")))
            rows.append(row)
        out[ws.get(A + "Name")] = rows
    return out


def clean(v):
    v = (v or "").strip()
    return "" if v in ("-", "—") else v


def main(path, out="data/inspeksi-alat.js"):
    S = read_sheets(path)
    # --- rekap ---
    R = S.get("Rekap") or []
    head = [h.strip() for h in R[0]]
    months = [h for h in head if h.endswith("(%)")]
    rekap = []
    for r in R[1:]:
        if not any(x.strip() for x in r): continue
        o = dict(zip(head, r + [""] * (len(head) - len(r))))
        upt = clean(o.get("UPT")); ultg = clean(o.get("ULTG")) or upt  # tanpa ULTG -> pakai nama UPT
        tot, pc = int(o.get("Total Alat") or 0), [float(o.get(m) or 0) for m in months]
        ex = next((x for x in rekap if x["upt"] == upt and x["ultg"] == ultg), None)
        if ex:  # gabungkan (mis. UPT BALI tanpa ULTG + ULTG "UPT BALI"): % ditimbang jumlah alat
            t = ex["total"] + tot
            ex["pct"] = [round((a * ex["total"] + b * tot) / t) if t else 0 for a, b in zip(ex["pct"], pc)]; ex["total"] = t
        else:
            rekap.append({"upt": upt, "ultg": ultg, "total": tot, "pct": [round(v) for v in pc]})
    # --- pemeriksaan ---
    P = S.get("Pemeriksaan per Peralatan") or []
    H = [h.strip() for h in P[0]]
    alat, idx, periksa = [], {}, []
    for r in P[1:]:
        if not any(x.strip() for x in r): continue
        o = dict(zip(H, r + [""] * (len(H) - len(r))))
        aid = clean(o.get("ID Alat"))
        if not aid: continue
        if aid not in idx:
            idx[aid] = len(alat)
            alat.append({"id": aid, "upt": clean(o.get("UPT")), "ultg": clean(o.get("ULTG")) or clean(o.get("UPT")), "gi": clean(o.get("GI")), "nama": clean(o.get("Nama Alat")),
                         "kat": clean(o.get("Kategori")), "merk": clean(o.get("Merk")), "tipe": clean(o.get("Type"))})
        else:  # lengkapi info alat yang kosong di baris sebelumnya
            a = alat[idx[aid]]
            for k, h in (("upt", "UPT"), ("ultg", "ULTG"), ("gi", "GI"), ("nama", "Nama Alat"), ("kat", "Kategori"), ("merk", "Merk"), ("tipe", "Type")):
                if (not a[k] or (k == "ultg" and a[k] == a["upt"])) and clean(o.get(h)): a[k] = clean(o.get(h))
        tgl = clean(o.get("Tanggal Periksa"))
        if str(o.get("Status", "")).lower().startswith("sudah") and re.match(r"\d{4}-\d{2}-\d{2}", tgl):
            periksa.append([idx[aid], tgl[:10], clean(o.get("Kebersihan")), clean(o.get("Kelengkapan")), clean(o.get("Fungsi")), clean(o.get("Keterangan"))])
    periksa.sort(key=lambda x: x[1], reverse=True)
    last = periksa[0][1] if periksa else ""
    doc = {"source": os.path.basename(path), "generated": datetime.date.today().isoformat(), "sampai": last,
           "rekapTahun": last[:4] if last else "", "bulan": [m.replace(" (%)", "") for m in months], "rekap": rekap, "alat": alat, "periksa": periksa}
    with open(out, "w", encoding="utf-8") as f:
        f.write("/* Dibuat otomatis oleh tools/xls_inspeksi_to_js.py dari export Data Pemeriksaan alat. */\n")
        f.write("window.INSPEKSI_ALAT = "); json.dump(doc, f, ensure_ascii=False, separators=(",", ":")); f.write(";\n")
    print(f"{len(alat)} alat, {len(periksa)} pemeriksaan (s.d. {last}), rekap {len(rekap)} baris -> {out}")


if __name__ == "__main__":
    if len(sys.argv) < 2: raise SystemExit(__doc__)
    main(sys.argv[1])
