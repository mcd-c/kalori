"""Build app/public/data/foods.json from the curated USDA list and Open Food Facts Turkey.

Inputs
  tools/data/usda_curated.psv           curated SR Legacy foods with Turkish names
  .tmp/usda/sr_legacy/.../*.csv         from tools/fetch_usda.py
  .tmp/off/tr_products.jsonl            from tools/fetch_off_tr.py (optional)
Outputs
  app/public/data/foods.json            the embedded lookup table
  .tmp/food_db_report.md                counts, nutrient coverage, rejected rows

Usage: python tools/build_food_db.py
"""
import csv
import datetime
import json
import pathlib
import re
import statistics
import sys
from collections import Counter

import dedupe
import dishes

ROOT = pathlib.Path(__file__).resolve().parent.parent
SR = next((ROOT / ".tmp" / "usda" / "sr_legacy").glob("FoodData_Central_sr_legacy_food_csv_*"), None)
CURATED = ROOT / "tools" / "data" / "usda_curated.psv"
OFF = ROOT / ".tmp" / "off" / "tr_products.jsonl"
OFF_NAMES = ROOT / ".tmp" / "off" / "names.json"
DISHES = ROOT / "tools" / "data" / "turkish_dishes.txt"
PIECES = ROOT / "tools" / "data" / "pieces.psv"
OUT = ROOT / "app" / "public" / "data" / "foods.json"
REPORT = ROOT / ".tmp" / "food_db_report.md"

# App nutrient key -> SR Legacy nutrient number(s), first one present wins.
# Units follow the app: g, mg or µg as in SR Legacy.
SR_NUTRIENTS = {
    "energy": ["208"], "protein": ["203"], "carbs": ["205"], "sugar": ["269", "269.3"],
    "fiber": ["291"], "fat": ["204"], "satFat": ["606"], "mufa": ["645"], "pufa": ["646"],
    "transFat": ["605"], "cholesterol": ["601"], "water": ["255"], "alcohol": ["221"],
    "caffeine": ["262"], "vitA": ["320"], "vitD": ["328"], "vitE": ["323"], "vitK": ["430"],
    "vitC": ["401"], "thiamin": ["404"], "riboflavin": ["405"], "niacin": ["406"],
    "pantothenic": ["410"], "vitB6": ["415"], "biotin": ["416"], "folate": ["435", "417"],
    "vitB12": ["418"], "choline": ["421"], "calcium": ["301"], "iron": ["303"],
    "magnesium": ["304"], "phosphorus": ["305"], "potassium": ["306"], "sodium": ["307"],
    "zinc": ["309"], "copper": ["312"], "manganese": ["315"], "selenium": ["317"],
    "iodine": ["314"], "fluoride": ["313"],
}
NUTRIENT_KEYS = list(SR_NUTRIENTS) + ["omega3", "omega6"]
# omega-3 = ALA (851, else undifferentiated 18:3) + EPA + DPA + DHA; omega-6 = LA (675, else 18:2) + AA (20:4)
OMEGA3 = (["851", "619"], ["629", "631", "621"])
OMEGA6 = (["675", "618"], ["620"])

# Open Food Facts stores every nutrient per 100 g in grams (energy in kcal); factor converts to app units.
OFF_NUTRIENTS = {
    "fat": ("fat_100g", 1), "satFat": ("saturated-fat_100g", 1), "transFat": ("trans-fat_100g", 1),
    "mufa": ("monounsaturated-fat_100g", 1), "pufa": ("polyunsaturated-fat_100g", 1),
    "omega3": ("omega-3-fat_100g", 1), "omega6": ("omega-6-fat_100g", 1),
    "cholesterol": ("cholesterol_100g", 1e3), "carbs": ("carbohydrates_100g", 1),
    "sugar": ("sugars_100g", 1), "fiber": ("fiber_100g", 1), "protein": ("proteins_100g", 1),
    "caffeine": ("caffeine_100g", 1e3), "vitA": ("vitamin-a_100g", 1e6), "vitD": ("vitamin-d_100g", 1e6),
    "vitE": ("vitamin-e_100g", 1e3), "vitK": ("vitamin-k_100g", 1e6), "vitC": ("vitamin-c_100g", 1e3),
    "thiamin": ("vitamin-b1_100g", 1e3), "riboflavin": ("vitamin-b2_100g", 1e3),
    "niacin": ("vitamin-pp_100g", 1e3), "vitB6": ("vitamin-b6_100g", 1e3),
    "folate": ("vitamin-b9_100g", 1e6), "vitB12": ("vitamin-b12_100g", 1e6),
    "biotin": ("biotin_100g", 1e6), "pantothenic": ("pantothenic-acid_100g", 1e3),
    "calcium": ("calcium_100g", 1e3), "iron": ("iron_100g", 1e3), "magnesium": ("magnesium_100g", 1e3),
    "phosphorus": ("phosphorus_100g", 1e3), "potassium": ("potassium_100g", 1e3),
    "zinc": ("zinc_100g", 1e3), "copper": ("copper_100g", 1e3), "manganese": ("manganese_100g", 1e3),
    "selenium": ("selenium_100g", 1e6), "iodine": ("iodine_100g", 1e6), "fluoride": ("fluoride_100g", 1e6),
}

ENRICHED_NOTE = ("ABD ürünü, zenginleştirilmiş undan yapılır: demir, B1, B2, B3 ve folat "
                 "Türkiye'deki karşılığından yüksek görünebilir.")

ML_PER_UNIT = {"cup": 236.588, "tbsp": 14.787, "tablespoon": 14.787, "tsp": 4.929,
               "teaspoon": 4.929, "fl oz": 29.574}
VOLUME_RE = re.compile(r"^(cup|tbsp|tablespoon|tsp|teaspoon|fl oz)( \([^)]*\))?$")


def rnd(x: float) -> float:
    """Three significant digits, at most three decimals: enough for a lookup table."""
    if x == 0:
        return 0
    digits = max(0, min(3, 2 - int(f"{abs(x):e}".split("e")[1])))
    v = round(x, digits)
    return int(v) if v == int(v) else v


def read_csv(name: str):
    with open(SR / name, encoding="utf-8", newline="") as f:
        yield from csv.DictReader(f)


def to_values(a: dict[str, float]) -> dict:
    """SR Legacy amounts by nutrient number -> app nutrient keys."""
    v = {}
    for key, nbrs in SR_NUTRIENTS.items():
        for n in nbrs:
            if n in a:
                v[key] = rnd(a[n])
                break
    for key, (first, rest) in (("omega3", OMEGA3), ("omega6", OMEGA6)):
        base = next((a[n] for n in first if n in a), None)
        if base is not None:
            v[key] = rnd(base + sum(a.get(n, 0) for n in rest))
    return v


def load_usda(report: list[str], extra_ids: set[str] = frozenset()) -> tuple[list[dict], dict[str, dict], dict[str, str]]:
    """Curated foods, plus nutrient values and names for every id asked for (recipes need some
    SR Legacy foods that are not offered on their own, like phyllo dough)."""
    rows = []
    for line in CURATED.read_text(encoding="utf-8").splitlines():
        if not line.strip() or line.startswith("#") or line.startswith("fdc_id|"):
            continue
        fdc, name, state, pair, aliases, yld, note = (line.split("|") + [""] * 7)[:7]
        assert state in ("raw", "cooked", "ready"), line
        assert note.strip() in ("", "z"), line
        rows.append(dict(fdc=fdc.strip(), name=name.strip(), state=state, pair=pair.strip(),
                         aliases=[a.strip() for a in aliases.split(",") if a.strip()],
                         yield_override=float(yld) if yld.strip() else None,
                         enriched=note.strip() == "z"))
    curated_ids = {r["fdc"] for r in rows}
    dupes = {i for i in curated_ids if sum(r["fdc"] == i for r in rows) > 1}
    assert not dupes, f"duplicate fdc ids: {dupes}"
    ids = curated_ids | set(extra_ids)

    nbr_by_id = {n["id"]: n["nutrient_nbr"] for n in read_csv("nutrient.csv")}
    desc = {f["fdc_id"]: f["description"] for f in read_csv("food.csv") if f["fdc_id"] in ids}
    missing = ids - desc.keys()
    assert not missing, f"fdc ids not in SR Legacy: {missing}"

    amounts: dict[str, dict[str, float]] = {i: {} for i in ids}
    for fn in read_csv("food_nutrient.csv"):
        if fn["fdc_id"] in ids and fn["amount"] != "":
            amounts[fn["fdc_id"]][nbr_by_id.get(fn["nutrient_id"], "")] = float(fn["amount"])

    densities: dict[str, list[float]] = {}
    for p in read_csv("food_portion.csv"):
        if p["fdc_id"] in ids and p["gram_weight"]:
            m = VOLUME_RE.match(p["modifier"].strip())
            if m and float(p["amount"] or 0) > 0:
                ml = float(p["amount"]) * ML_PER_UNIT[m.group(1)]
                densities.setdefault(p["fdc_id"], []).append(float(p["gram_weight"]) / ml)

    values = {i: to_values(amounts[i]) for i in ids}
    names = {r["fdc"]: r["name"] for r in rows}
    names.update({i: desc[i] for i in ids - curated_ids})
    foods = []
    for r in rows:
        v = dict(values[r["fdc"]])
        food = {"id": f"u{r['fdc']}", "n": r["name"], "s": r["state"], "u": "g", "src": "usda", "v": v}
        if r["aliases"]:
            food["a"] = r["aliases"]
        if r["pair"]:
            food["p"] = r["pair"]
        if r["fdc"] in densities:
            food["d"] = rnd(statistics.median(densities[r["fdc"]]))
        if r["enriched"]:
            food["note"] = ENRICHED_NOTE
        food["_desc"] = desc[r["fdc"]]
        food["_yield_override"] = r["yield_override"]
        foods.append(food)

    add_yields(foods, report)
    report.append(f"\n## USDA SR Legacy\n\n{len(foods)} besin.\n")
    report.append("| ad | USDA açıklaması |\n|---|---|")
    report.extend(f"| {f['n']} | {f['_desc']} |" for f in foods)
    for f in foods:
        del f["_desc"], f["_yield_override"]
    return foods, values, names


def fat_free_dry_matter(v: dict) -> float | None:
    if "water" not in v or "fat" not in v:
        return None
    return 100 - v["water"] - v["fat"]


def add_yields(foods: list[dict], report: list[str]) -> None:
    """y = cooked weight / raw weight. Fat-free dry matter (protein, carbohydrate, minerals)
    is what survives boiling, roasting and frying: water and fat move in and out, so the
    ratio of fat-free dry matter per 100 g between the raw and cooked entry gives the yield."""
    report.append("\n## Pişirme verimleri (pişmiş / çiğ ağırlık)\n")
    by_pair: dict[str, list[dict]] = {}
    for f in foods:
        if "p" in f:
            by_pair.setdefault(f["p"], []).append(f)
    for key, group in by_pair.items():
        raws = [f for f in group if f["s"] == "raw"]
        cooked = [f for f in group if f["s"] == "cooked"]
        assert len(raws) == 1, f"pair {key} needs exactly one raw entry, has {len(raws)}"
        raw = raws[0]
        if not cooked:
            assert raw["_yield_override"], f"pair {key} has no cooked entry and no yield"
            raw["y"] = raw["_yield_override"]
            report.append(f"- {raw['n']}: {raw['y']} (elle verilen, pişmiş kaydı yok)")
            continue
        r_ffdm = fat_free_dry_matter(raw["v"])
        for c in cooked:
            c_ffdm = fat_free_dry_matter(c["v"])
            assert r_ffdm and c_ffdm, f"water/fat missing for yield in pair {key}"
            c["y"] = rnd(r_ffdm / c_ffdm)
            report.append(f"- {c['n']}: {c['y']}")


AMOUNT_RE = re.compile(r"(?:(\d+)\s*[x×*]\s*)?(\d+(?:[.,]\d+)?)\s*(kg|gr|g|ml|cl|lt|l)(?:e|℮)?(?![a-zçğıöşü])")
UNIT_FACTOR = {"kg": ("g", 1000), "gr": ("g", 1), "g": ("g", 1), "ml": ("ml", 1), "cl": ("ml", 10),
               "lt": ("ml", 1000), "l": ("ml", 1000)}


def parse_amount(text: str, base_unit: str, density: float | None) -> tuple[float, float | None] | None:
    """'90 g' -> (90, None); '6 x 25 g' -> (150, 25); '1 portion (30 g)' -> (30, None).
    The amount is converted to the food's own unit (g or ml); None when it cannot be."""
    m = AMOUNT_RE.search(text.lower().replace("℮", ""))
    if not m:
        return None
    count, value, unit = m.group(1), float(m.group(2).replace(",", ".")), m.group(3)
    unit, factor = UNIT_FACTOR[unit]
    value *= factor
    if unit != base_unit:
        if not density:
            return None
        value = value * density if unit == "ml" else value / density
    if count:
        return value * int(count), value
    return value, None


def load_off(report: list[str]) -> list[dict]:
    if not OFF.exists():
        report.append("\n## Open Food Facts\n\nAtlandı: .tmp/off/tr_products.jsonl yok (tools/fetch_off_tr.py).\n")
        return []
    # Names the export leaves empty, looked up by barcode (tools/fetch_off_names.py).
    names = json.loads(OFF_NAMES.read_text(encoding="utf-8")) if OFF_NAMES.exists() else {}
    cands, rejected, seen = [], {}, set()

    def reject(reason: str) -> None:
        rejected[reason] = rejected.get(reason, 0) + 1

    for line in OFF.read_text(encoding="utf-8").splitlines():
        p = json.loads(line)
        code = (p.get("code") or "").strip()
        looked_up = names.get(code, {})
        name = (p.get("product_name") or looked_up.get("name") or "").strip()
        if not re.fullmatch(r"\d{8,14}", code):
            reject("geçersiz barkod")
            continue
        if code in seen:
            reject("tekrarlanan barkod")
            continue
        if not name:
            reject("ad yok")
            continue

        def num(col: str) -> float | None:
            try:
                x = float(p.get(col) or "")
            except ValueError:
                return None
            return x if x >= 0 else None

        kcal = num("energy-kcal_100g")
        if kcal is None and num("energy_100g") is not None:
            kcal = num("energy_100g") / 4.184
        prot, fat, carb = num("proteins_100g"), num("fat_100g"), num("carbohydrates_100g")
        if None in (kcal, prot, fat, carb):
            reject("enerji veya makro eksik")
            continue
        if max(prot, fat, carb) > 100 or prot + fat + carb > 105 or kcal > 900:
            reject("100 g'ı aşan değer")
            continue
        fiber = num("fiber_100g") or 0
        alcohol_g = (num("alcohol_100g") or 0) * 0.789  # OFF alcohol is % vol
        expected = 4 * prot + 4 * carb + 9 * fat + 2 * fiber + 7 * alcohol_g
        if abs(kcal - expected) > 0.15 * max(kcal, expected) + 15:
            reject("enerji makrolarla tutarsız")
            continue
        v = {"energy": rnd(kcal)}
        for key, (col, factor) in OFF_NUTRIENTS.items():
            x = num(col)
            if x is not None:
                v[key] = rnd(x * factor)
        sodium = num("sodium_100g")
        salt = num("salt_100g")
        if sodium is not None:
            v["sodium"] = rnd(sodium * 1e3)
        elif salt is not None:
            v["sodium"] = rnd(salt / 2.5 * 1e3)
        if alcohol_g:
            v["alcohol"] = rnd(alcohol_g)
        liquid = bool(re.search(r"\d\s*(ml|cl|l|lt|litre|liter)\b", (p.get("quantity") or "").lower()))
        food = {"id": f"o{code}", "n": name, "s": "ready", "u": "ml" if liquid else "g",
                "src": "off", "bc": code, "v": v}
        if liquid:
            food["d"] = 1  # label values are per 100 ml; grams entered for drinks are taken as ml
        # Package and serving sizes, in the food's own unit, so a whole pack can be logged in one tap.
        pack = parse_amount(p.get("quantity") or "", food["u"], food.get("d"))
        piece = None
        if pack and 5 <= pack[0] <= 10000:
            food["pk"] = rnd(pack[0])
            piece = pack[1]  # multipacks: one piece of "6 x 25 g"
        serving = parse_amount(p.get("serving_size") or "", food["u"], food.get("d"))
        # A "serving" of exactly 100 is usually the per-100 reference column, not a real portion.
        sv = serving[0] if serving and serving[0] != 100 else piece
        if sv and 5 <= sv <= 2000 and sv < food.get("pk", float("inf")):
            food["sv"] = rnd(sv)
        all_brands = p.get("brands") or looked_up.get("brand") or ""
        brand = all_brands.split(",")[0].strip()
        if brand:
            food["b"] = brand
        seen.add(code)
        brands = dedupe.brand_set(all_brands)
        cands.append({"food": food, "brands": brands, "key": dedupe.name_key(name, brands),
                      "score": dedupe.reliability(p, v)})

    # One product, many entries (pack sizes, reprints, several volunteers): merge them (tools/dedupe.py).
    foods, merged = dedupe.merge_duplicates(cands, rnd)
    methods = Counter(m for m, _, _ in merged)
    report.append(f"\n## Open Food Facts (Türkiye)\n\n{len(cands)} geçerli kayıt → {len(foods)} ürün. "
                  f"Birleştirmeler: {methods['agree']} tutarlı, {methods['majority']} çoğunluk, "
                  f"{methods['copy']} porsiyon kopyası atıldı, {methods['picked']} en güvenilir seçildi, "
                  f"{methods['averaged']} ortalama alındı, {methods['joined']} ad farkına rağmen değerleri tutan ürün birleşti; "
                  f"{methods['split']} ürün farklı varyant olarak ayrı kaldı.\n")
    report.append(f"Paket miktarı olan: {sum('pk' in f for f in foods)} · "
                  f"porsiyon miktarı olan: {sum('sv' in f for f in foods)}\n")
    report.append("Reddedilenler:\n")
    report.extend(f"- {k}: {n}" for k, n in sorted(rejected.items(), key=lambda kv: -kv[1]))
    report.append("\n### Birleştirilen gruplar (seçilen ve ortalaması alınanlar önce)\n")
    report.append("Her grupta: sonuç, ardından kayıtlar (güvenilirlik puanı · enerji/protein/karbonhidrat/yağ).\n")
    order = {"averaged": 0, "picked": 1, "split": 2, "joined": 3, "copy": 4, "majority": 5, "agree": 6}
    for method, members, food in sorted(merged, key=lambda m: (order[m[0]], m[2]["n"])):
        core = lambda v: "/".join(f"{v[k]:g}" for k in dedupe.CORE)  # noqa: E731
        report.append(f"- **{food['n']}** [{food.get('b', '')}] {method}: {core(food['v'])}")
        for c in sorted(members, key=lambda c: -c["score"]):
            report.append(f"  - {c['food']['n']} · {c['score']:.1f} · {core(c['food']['v'])}")
    return foods


def add_pieces(foods: list[dict], report: list[str]) -> None:
    """Average weight of one piece ("1 adet elma", "1 dilim ekmek") from tools/data/pieces.psv.
    Cooked members of a raw/cooked pair without their own line get raw piece × yield."""
    by_name = {f["n"]: f for f in foods}
    for line in PIECES.read_text(encoding="utf-8").splitlines():
        if not line.strip() or line.startswith("#"):
            continue
        name, label, grams = (s.strip() for s in line.split("|"))
        assert name in by_name, f"pieces.psv: '{name}' is not a food"
        if label == "yok":
            by_name[name]["_no_pieces"] = True
            continue
        by_name[name]["pc"] = rnd(float(grams))
        by_name[name]["pcn"] = label
    raw_piece = {f["p"]: f for f in foods if f.get("p") and f["s"] == "raw" and "pc" in f}
    derived = 0
    for f in foods:
        if f.pop("_no_pieces", False):
            continue
        if f["s"] == "cooked" and "pc" not in f and f.get("p") in raw_piece and f.get("y"):
            raw = raw_piece[f["p"]]
            f["pc"] = rnd(raw["pc"] * f["y"])
            f["pcn"] = raw["pcn"]
            derived += 1
    report.append(f"\n## Tane ağırlıkları\n\n{sum('pc' in f for f in foods)} besinde tane/dilim birimi "
                  f"({derived} tanesi pişmiş halin çiğ tane × verimle türetildi).\n")


def coverage(foods: list[dict], title: str, report: list[str]) -> None:
    if not foods:
        return
    report.append(f"\n## Değer doluluğu: {title} ({len(foods)} kayıt)\n")
    report.append("| besin öğesi | dolu % |\n|---|---|")
    for key in NUTRIENT_KEYS:
        pct = 100 * sum(key in f["v"] for f in foods) / len(foods)
        report.append(f"| {key} | {pct:.0f} |")


def main() -> None:
    if SR is None:
        sys.exit("SR Legacy not found: run python tools/fetch_usda.py first")
    report = [f"# Besin veritabanı raporu ({datetime.date.today()})"]
    keys, recipes = dishes.parse(DISHES)
    name_to_fdc = {line.split("|")[1].strip(): line.split("|")[0].strip()
                   for line in CURATED.read_text(encoding="utf-8").splitlines()
                   if line.strip() and not line.startswith(("#", "fdc_id|"))}
    usda, values, names = load_usda(report, dishes.fdc_ids(keys, name_to_fdc))
    ready = dishes.build(keys, recipes, name_to_fdc, values, names, rnd, report)
    add_pieces(usda + ready, report)
    off = load_off(report)
    coverage(usda, "USDA", report)
    coverage(off, "Open Food Facts", report)
    db = {
        "version": datetime.date.today().isoformat(),
        "sources": {
            "usda": "USDA FoodData Central, SR Legacy (2018). ABD Tarım Bakanlığı, kamuya açık veri.",
            "off": "Open Food Facts (Türkiye). Open Database License (ODbL), openfoodfacts.org.",
            "dish": "Standart ev tariflerinden USDA malzeme değerleriyle hesaplanan Türk yemekleri.",
        },
        "nutrients": NUTRIENT_KEYS,
        "foods": usda + ready + off,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(db, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text("\n".join(report) + "\n", encoding="utf-8")
    print(f"{len(usda)} USDA + {len(ready)} dishes + {len(off)} OFF foods -> {OUT.relative_to(ROOT)} "
          f"({OUT.stat().st_size / 1e6:.2f} MB); report: {REPORT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
