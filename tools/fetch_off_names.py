"""Look up Turkish names for products the OFF export lists without a name.

The CSV export only carries the main-language name; many Turkish products have it empty
but do have product_name_tr. For products with nutrition values and no name, this asks the
product API (no account needed) one barcode at a time: a request every 2 s, backing off
when OFF answers 429 (it does so for faster bursts, December 2026).

Input:  .tmp/off/tr_products.jsonl (tools/fetch_off_tr.py)
Output: .tmp/off/names.json  {barcode: {"name": ..., "brand": ...}}
Usage:  python tools/fetch_off_names.py
"""
import json
import pathlib
import time
import urllib.error
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / ".tmp" / "off" / "tr_products.jsonl"
OUT = ROOT / ".tmp" / "off" / "names.json"
API = "https://world.openfoodfacts.org/api/v2/product/{}?fields=product_name_tr,product_name,product_name_en,brands"


DELAY = 2.0  # seconds between requests; OFF answers bursts with 429


def lookup(code: str) -> dict | None:
    """The product, {} when OFF has none, None when every attempt failed."""
    req = urllib.request.Request(API.format(code), headers={"User-Agent": "kaloriApp-personal/0.1"})
    for attempt in range(5):
        try:
            return json.load(urllib.request.urlopen(req, timeout=30)).get("product") or {}
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return {}
            wait = int(e.headers.get("Retry-After") or 0) or 60 * (attempt + 1)
            print(code, f"HTTP {e.code}, waiting {wait}s", flush=True)
            time.sleep(wait)
        except Exception as e:  # network hiccup: wait and retry
            print(code, "failed:", e, flush=True)
            time.sleep(10)
    return None


def main() -> None:
    names = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {}
    todo = []
    for line in SRC.read_text(encoding="utf-8").splitlines():
        p = json.loads(line)
        has_nutrition = all(p.get(k) for k in ("proteins_100g", "fat_100g", "carbohydrates_100g"))
        if not p.get("product_name") and has_nutrition and p["code"] not in names:
            todo.append(p["code"])
    print(f"{len(todo)} products to look up")
    for i, code in enumerate(todo, 1):
        prod = lookup(code)
        if prod is None:  # not recorded, so the next run retries it
            continue
        name = (prod.get("product_name_tr") or prod.get("product_name") or prod.get("product_name_en") or "").strip()
        names[code] = {"name": name, "brand": (prod.get("brands") or "").split(",")[0].strip()}
        if i % 50 == 0:
            OUT.write_text(json.dumps(names, ensure_ascii=False), encoding="utf-8")
            print(f"{i}/{len(todo)}", flush=True)
        time.sleep(DELAY)
    OUT.write_text(json.dumps(names, ensure_ascii=False), encoding="utf-8")
    print(f"done: {sum(1 for v in names.values() if v['name'])} named of {len(names)}")


if __name__ == "__main__":
    main()
