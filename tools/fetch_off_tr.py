"""Extract the products sold in Turkey from the Open Food Facts full CSV export.

The OFF search API needs an account, so this streams the nightly export
(en.openfoodfacts.org.products.csv.gz, ~1.6 GB) and keeps only rows whose
countries_tags contain en:turkey. Nothing but the filtered rows is written:
.tmp/off/tr_products.jsonl (a few tens of MB at most).

Data: Open Food Facts, Open Database License (ODbL).
Usage: python tools/fetch_off_tr.py
"""
import csv
import gzip
import io
import json
import pathlib
import time
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / ".tmp" / "off" / "tr_products.jsonl"
URL = "https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz"

KEEP = [
    "code", "product_name", "brands", "quantity", "serving_size", "countries_tags",
    # Reliability signals used to pick between duplicate entries of one product.
    "completeness", "last_modified_t", "unique_scans_n", "states_tags", "data_quality_errors_tags",
    "image_nutrition_url",
    "energy-kcal_100g", "energy_100g", "fat_100g", "saturated-fat_100g", "trans-fat_100g",
    "monounsaturated-fat_100g", "polyunsaturated-fat_100g", "omega-3-fat_100g", "omega-6-fat_100g",
    "cholesterol_100g", "carbohydrates_100g", "sugars_100g", "fiber_100g", "proteins_100g",
    "salt_100g", "sodium_100g", "alcohol_100g", "caffeine_100g",
    "vitamin-a_100g", "vitamin-d_100g", "vitamin-e_100g", "vitamin-k_100g", "vitamin-c_100g",
    "vitamin-b1_100g", "vitamin-b2_100g", "vitamin-pp_100g", "vitamin-b6_100g", "vitamin-b9_100g",
    "vitamin-b12_100g", "biotin_100g", "pantothenic-acid_100g", "calcium_100g", "iron_100g",
    "magnesium_100g", "phosphorus_100g", "potassium_100g", "zinc_100g", "copper_100g",
    "manganese_100g", "selenium_100g", "iodine_100g", "fluoride_100g",
]


def main() -> None:
    OUT.parent.mkdir(parents=True, exist_ok=True)
    csv.field_size_limit(2**31 - 1)
    req = urllib.request.Request(URL, headers={"User-Agent": "kaloriApp-personal/0.1"})
    start, kept, total = time.time(), 0, 0
    with urllib.request.urlopen(req) as resp, OUT.open("w", encoding="utf-8") as out:
        text = io.TextIOWrapper(gzip.GzipFile(fileobj=resp), encoding="utf-8", errors="replace", newline="")
        reader = csv.reader(text, delimiter="\t", quoting=csv.QUOTE_NONE)
        header = next(reader)
        idx = {name: header.index(name) for name in KEEP if name in header}
        tags = idx["countries_tags"]
        for row in reader:
            total += 1
            if total % 500_000 == 0:
                print(f"{total:,} rows read, {kept:,} kept, {time.time() - start:.0f}s", flush=True)
            if len(row) <= tags or "en:turkey" not in row[tags]:
                continue
            rec = {name: row[i] for name, i in idx.items() if i < len(row) and row[i] != ""}
            out.write(json.dumps(rec, ensure_ascii=False) + "\n")
            kept += 1
    print(f"done: {kept:,} Turkish products out of {total:,} -> {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
