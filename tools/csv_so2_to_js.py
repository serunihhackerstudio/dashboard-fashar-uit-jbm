#!/usr/bin/env python3
"""Salin sheet DATA "Monitoring Lifetime Sensor SO2 SF6 Analyzer" (CSV) ke data/sensor-so2.js.

Pakai: python3 tools/csv_so2_to_js.py <DATA.csv> <tanggal-ambil YYYY-MM-DD>
CSV: File > Download > Comma-separated values (.csv) dari sheet DATA.
Hanya tabel utama yang diambil (berhenti di baris kosong pertama); kolom created_by/CREATED_AT tidak disertakan.
"""
import csv, io, json, pathlib, sys

src, ambil = sys.argv[1], sys.argv[2]
rows = list(csv.reader(io.StringIO(pathlib.Path(src).read_text(encoding="utf-8-sig"))))
head = [h.strip() for h in rows[0]]
keep = [i for i, h in enumerate(head) if h and h.lower() not in ("created_by", "created_at")]
out = [[head[i] for i in keep]]
for r in rows[1:]:
    if not any(c.strip() for c in r):
        break
    out.append([r[i].strip() if i < len(r) else "" for i in keep])
body = ",\n".join("  " + json.dumps(r, ensure_ascii=False) for r in out)
pathlib.Path(__file__).resolve().parent.parent.joinpath("data/sensor-so2.js").write_text(
    f'/* Dibuat oleh tools/csv_so2_to_js.py dari sheet DATA "Monitoring Lifetime Sensor SO2 SF6 Analyzer" */\nwindow.SENSOR_SO2 = {{ ambil: "{ambil}", tabel: [\n{body}\n] }};\n', encoding="utf-8")
print(len(out) - 1, "alat")
