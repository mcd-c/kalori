"""Download USDA FoodData Central SR Legacy (CSV) into .tmp/usda/ and extract it.

SR Legacy (April 2018) is the final release of the USDA National Nutrient
Database for Standard Reference: the most complete vitamin/mineral profiles USDA
publishes, and US federal data free to reuse.

Usage: python tools/fetch_usda.py
"""
import pathlib
import urllib.request
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / ".tmp" / "usda"
URL = "https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip"


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    zip_path = OUT / URL.rsplit("/", 1)[1]
    if not zip_path.exists():
        print(f"downloading {URL}")
        urllib.request.urlretrieve(URL, zip_path)
    with zipfile.ZipFile(zip_path) as z:
        z.extractall(OUT / "sr_legacy")
    csvs = sorted(p.relative_to(OUT) for p in (OUT / "sr_legacy").rglob("*.csv"))
    print("extracted:", *csvs, sep="\n  ")


if __name__ == "__main__":
    main()
