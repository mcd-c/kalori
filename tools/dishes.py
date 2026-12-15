"""Nutrition of ready Turkish dishes, computed from average home recipes (tools/data/turkish_dishes.txt).

For each dish: add up the raw ingredients (USDA SR Legacy values), take off the weight lost
in cooking (evaporation, drippings), apply typical vitamin losses for the cooking method,
and express the result per 100 g of the cooked dish. This is the standard recipe method used
by food composition tables when a dish has not been analysed in a laboratory.
"""
import pathlib
import re

# Share of each vitamin left after cooking: rounded typical values from the USDA Table of
# Nutrient Retention Factors, Release 6 (2007), for mixed dishes and vegetables. Minerals,
# protein, fat and fibre are taken as fully retained, since the cooking liquid is eaten too.
RETENTION = {
    "haşlama": {"vitC": 0.55, "thiamin": 0.8, "riboflavin": 0.9, "niacin": 0.9, "vitB6": 0.8,
                "folate": 0.7, "vitB12": 0.9, "vitA": 0.9, "pantothenic": 0.85},
    "fırın": {"vitC": 0.7, "thiamin": 0.8, "riboflavin": 0.9, "niacin": 0.9, "vitB6": 0.85,
              "folate": 0.75, "vitB12": 0.9, "vitA": 0.9, "pantothenic": 0.85},
    "kızartma": {"vitC": 0.6, "thiamin": 0.8, "riboflavin": 0.9, "niacin": 0.9, "vitB6": 0.8,
                 "folate": 0.75, "vitB12": 0.9, "vitA": 0.85, "pantothenic": 0.85},
    "ızgara": {"vitC": 0.8, "thiamin": 0.75, "riboflavin": 0.9, "niacin": 0.85, "vitB6": 0.8,
               "folate": 0.8, "vitB12": 0.85, "vitA": 0.9, "pantothenic": 0.85},
    "çiğ": {},
}
WATER = "su"
# A nutrient is given only when ingredients carrying it make up this share of the dish's dry ingredients.
MIN_COVERAGE = 0.9
NOTE = ("Ortalama ev tarifinden, malzemelerin USDA değerleriyle hesaplanmıştır; tarif ve porsiyon "
        "evden eve değişir. Kendi tarifin farklıysa Tarif bölümünden kendin oluşturabilirsin.")


def tr_lower(s: str) -> str:
    return s.replace("I", "ı").replace("İ", "i").lower()


def slug(name: str) -> str:
    table = str.maketrans("çğıöşüÇĞİÖŞÜ", "cgiosuCGIOSU")
    return re.sub(r"[^a-z0-9]+", "-", name.translate(table).lower()).strip("-")


def parse(path: pathlib.Path) -> tuple[dict[str, str], list[dict]]:
    """Returns ingredient keys (key -> curated name or 'fdc:<id>') and dishes in file order."""
    keys: dict[str, str] = {}
    dishes: list[dict] = []
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("@"):
            key, ref = (s.strip() for s in line[1:].split("=", 1))
            keys[key] = ref
        elif line.startswith("=="):
            parts = [p.strip() for p in line[2:].split("|")]
            name, method, loss, portion, aliases = parts[:5]
            assert method in RETENTION, f"{name}: unknown method {method}"
            dishes.append({"name": name, "method": method, "loss": float(loss) / 100,
                           "portion": float(portion), "drink": "içecek" in parts[5:],
                           "aliases": [a.strip() for a in aliases.split(",") if a.strip()],
                           "items": []})
        else:
            for item in filter(None, (s.strip() for s in line.split(","))):
                ref, amount = item.rsplit(" ", 1)
                dishes[-1]["items"].append((ref.strip(), float(amount)))
    return keys, dishes


def fdc_ids(keys: dict[str, str], name_to_fdc: dict[str, str]) -> set[str]:
    """Every SR Legacy id the recipes need."""
    out = set()
    for key, ref in keys.items():
        if ref.startswith("fdc:"):
            out.add(ref[4:])
        else:
            assert ref in name_to_fdc, f"@{key}: '{ref}' is not in usda_curated.psv"
            out.add(name_to_fdc[ref])
    return out


def build(keys: dict[str, str], dishes: list[dict], name_to_fdc: dict[str, str],
          values: dict[str, dict], label: dict[str, str], rnd, report: list[str]) -> list[dict]:
    """values: fdc id -> nutrients per 100 g; label: fdc id -> Turkish name for the recipe text."""
    done: dict[str, dict] = {}
    foods = []
    report.append("\n## Hazır yemekler (standart tariften hesaplanan)\n")
    report.append("| yemek | pişmiş g / tencere | kcal | protein | karb. | yağ | porsiyon g |\n|---|---|---|---|---|---|---|")
    for d in dishes:
        parts: list[tuple[dict, float]] = []  # (nutrients per 100 g, grams)
        text: list[str] = []
        for ref, grams in d["items"]:
            if ref == WATER:
                parts.append(({"water": 100.0}, grams))
                text.append(f"su {grams:g} g")
            elif ref.startswith("="):
                dish = done[ref[1:].strip()]  # an earlier dish, already cooked
                parts.append((dish["v"], grams))
                text.append(f"{tr_lower(dish['n'])} {grams:g} g")
            else:
                assert ref in keys, f"{d['name']}: unknown ingredient '{ref}'"
                target = keys[ref]
                fdc = target[4:] if target.startswith("fdc:") else name_to_fdc[target]
                parts.append((values[fdc], grams))
                # SR Legacy foods outside the curated list are named by their recipe key (yufka, pekmez).
                shown = ref if target.startswith("fdc:") else tr_lower(label[fdc]).removesuffix(", çiğ")
                text.append(f"{shown} {grams:g} g")
        raw_total = sum(g for _, g in parts)
        cooked = raw_total * (1 - d["loss"])
        dry = sum(g * (1 - v.get("water", 0) / 100) for v, g in parts) or 1
        total: dict[str, float] = {}
        for key in {k for v, _ in parts for k in v}:
            known = sum(g * (1 - v.get("water", 0) / 100) for v, g in parts if key in v)
            if key != "water" and known / dry < MIN_COVERAGE:
                continue  # too many ingredients lack this value: unknown, not zero
            total[key] = sum(v[key] * g / 100 for v, g in parts if key in v)
        total["water"] = max(0.0, total.get("water", 0) - (raw_total - cooked))
        for key, keep in RETENTION[d["method"]].items():
            if key in total:
                total[key] *= keep
        per100 = {k: rnd(x * 100 / cooked) for k, x in total.items()}
        food = {"id": f"y-{slug(d['name'])}", "n": d["name"], "s": "ready", "u": "g", "src": "dish",
                "v": per100, "sv": rnd(d["portion"]), "note": NOTE,
                "rc": f"{', '.join(text)}. Pişmiş ağırlık ≈ {cooked:.0f} g ({d['method']}).",
                "a": d["aliases"]}
        if d["drink"]:
            food["d"] = 1
        done[d["name"]] = food
        foods.append(food)
        report.append(f"| {d['name']} | {cooked:.0f} | {per100['energy']:g} | {per100.get('protein', 0):g} | "
                      f"{per100.get('carbs', 0):g} | {per100.get('fat', 0):g} | {d['portion']:g} |")
    return foods
