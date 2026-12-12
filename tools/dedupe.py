"""Merge Open Food Facts entries that describe the same product into one entry.

Open Food Facts is filled in by volunteers, so one product often appears several times:
another barcode for another pack size, a reprint, or a second person typing the label.

Same product = same name once the brand and pack size are taken out of it, and at least
one brand in common (or no brand on either). For each such group:

0. An entry whose every value is the same fraction of another's (e.g. all ×0.25) is the label's
   per-serving column typed in as per 100 g: it is dropped.                         "copy"
1. All entries agree on energy, protein, carbohydrate and fat (within 7 % / 15 kcal for energy,
   10 % / 1.5 g for the others) -> keep the most reliable entry, fill its missing
   nutrients from the others.                                                       "agree"
2. Most entries agree and one or two do not -> the agreeing majority wins, outliers drop.
                                                                                     "majority"
3. Energies more than 25 % apart with no majority -> different products sold under one
   name (regular and light, say): they stay separate entries.                       "split"
4. No majority, but one entry is clearly more reliable than the next -> that entry. "picked"
5. Otherwise -> the mean of all entries, with a note in the app saying so.          "averaged"

A second pass then joins products whose names differ only by a category word ("Tutku" and
"Tutku bisküvi") or where one entry has no brand ("Pepsi" and Pepsi's "Pepsi"), but only when
their values agree, since a looser name match needs the numbers to confirm it.   "joined"

Reliability comes from what OFF itself records: how complete the entry is, whether a photo
of the nutrition table backs the numbers, how often it is scanned, how recently it was
edited, and whether OFF flags data quality errors on it.
"""
import math
import re
import time
import unicodedata
from collections import Counter

FOLD = str.maketrans("çğıöşüâîûéè", "cgiosuaiuee")
# Pack sizes in a name: "400 g", "6 x 25g", "2.5 litre", "330.ml". Matched before punctuation is dropped.
SIZE_RE = re.compile(r"(?<![a-z0-9])\d+(?:[.,]\d+)?[\s.]*(?:x\s*\d+(?:[.,]\d+)?[\s.]*)?"
                     r"(?:kg|gram|gr|g|ml|cl|litre|liter|lt|l)(?![a-z])")
# Category nouns that some volunteers add to a product name and others leave out.
GENERIC = {"biskuvi", "biskuvisi", "biscuit", "biscuits", "cookie", "cookies", "kurabiye", "kurabiyesi",
           "kraker", "krakeri", "cracker", "crackers", "gofret", "gofreti", "wafer", "wafers", "cikolata",
           "cikolatasi", "chocolate", "kek", "keki", "cake", "icecek", "icecegi", "drink", "bar", "bari",
           "puding", "pudding", "cips", "cipsi", "chips"}
CORE = ("energy", "protein", "carbs", "fat")
MARGIN = 1.0  # reliability points one entry must lead by to be picked over the others
AVERAGED_NOTE = ("Open Food Facts'te bu ürün için birbirini tutmayan {n} kayıt vardı ve hiçbiri "
                 "belirgin şekilde daha güvenilir değildi; değerler bu kayıtların ortalamasıdır.")


def fold(s: str) -> str:
    """Turkish lowercase without diacritics; punctuation kept."""
    s = s.replace("I", "ı").replace("İ", "i").lower().translate(FOLD)
    return "".join(c for c in unicodedata.normalize("NFD", s) if not unicodedata.combining(c))


def norm(s: str) -> str:
    """Same folding as the app's search: Turkish lowercase, no diacritics, words only."""
    return re.sub(r"[^a-z0-9%]+", " ", fold(s)).strip()


def brand_set(brands: str) -> set[str]:
    return {b for b in (norm(x) for x in brands.split(",")) if b}


def name_key(name: str, brands: set[str]) -> str:
    """'Ülker Çokokrem 400 g' with brand Ülker -> 'cokokrem'."""
    sizeless = norm(SIZE_RE.sub(" ", fold(name)))
    brand_tokens = {t for b in brands for t in b.split()}
    tokens = [t for t in sizeless.split() if t not in brand_tokens]
    return " ".join(tokens or sizeless.split())


def reliability(p: dict, v: dict, now: float | None = None) -> float:
    """Points from the signals OFF keeps on an entry (higher = more trustworthy)."""
    now = now or time.time()
    score = 2 * float(p.get("completeness") or 0)
    if p.get("image_nutrition_url"):
        score += 1  # the numbers can be checked against a photo of the label
    scans = float(p.get("unique_scans_n") or 0)
    score += min(1.0, math.log10(1 + scans) / 2)
    modified = float(p.get("last_modified_t") or 0)
    if modified:
        years = (now - modified) / (365.25 * 86400)
        score += max(0.0, 1 - years / 6)
    if p.get("data_quality_errors_tags"):
        score -= 1
    score += 0.05 * len(v)
    return score


def agree(a: dict, b: dict) -> bool:
    for k in CORE:
        x, y = a[k], b[k]
        tolerance = max(0.07 * max(x, y), 15) if k == "energy" else max(0.10 * max(x, y), 1.5)
        if abs(x - y) > tolerance:
            return False
    return True


def scaled_copy(a: dict, b: dict) -> dict | None:
    """When one entry is the other times a constant (a per-serving column typed as per 100 g),
    return the copy, else None. Pack and serving sizes say which side is per serving;
    without them, a smaller copy of a solid food is the serving (30 g of biscuits), and a
    larger copy of a drink is the serving (a 330 ml can)."""
    hi, lo = (a, b) if a["food"]["v"]["energy"] >= b["food"]["v"]["energy"] else (b, a)
    vh, vl = hi["food"]["v"], lo["food"]["v"]
    if not vh["energy"]:
        return None
    r = vl["energy"] / vh["energy"]
    if not 0.05 <= r <= 0.8:
        return None
    ratios = [vl[k] / vh[k] for k in ("protein", "carbs", "fat") if vh[k] >= 1 and vl[k] >= 0.5]
    if not ratios or any(abs(x - r) > 0.15 * r + 0.02 for x in ratios):
        return None
    sizes = [s for e in (a, b) for s in (e["food"].get("pk"), e["food"].get("sv")) if s]
    if any(abs(100 * r - s) <= 0.15 * s for s in sizes):
        return lo
    if any(abs(100 / r - s) <= 0.15 * s for s in sizes):
        return hi
    return hi if lo["food"]["u"] == "ml" else lo


def cluster(entries: list[dict]) -> list[list[dict]]:
    """Greedy, most reliable first: an entry joins the first cluster whose leader it agrees with."""
    clusters: list[list[dict]] = []
    for c in entries:
        for cl in clusters:
            if agree(cl[0]["food"]["v"], c["food"]["v"]):
                cl.append(c)
                break
        else:
            clusters.append([c])
    return clusters


def group(cands: list[dict]) -> list[list[dict]]:
    """Cands carry 'key' (name key) and 'brands'. Groups share a name key and a brand."""
    by_name: dict[str, list[dict]] = {}
    for c in cands:
        by_name.setdefault(c["key"], []).append(c)
    groups = []
    for members in by_name.values():
        parent = list(range(len(members)))

        def find(i: int) -> int:
            while parent[i] != i:
                parent[i] = parent[parent[i]]
                i = parent[i]
            return i

        for i in range(len(members)):
            for j in range(i + 1, len(members)):
                a, b = members[i]["brands"], members[j]["brands"]
                if (a & b) or (not a and not b):
                    parent[find(i)] = find(j)
        clusters: dict[int, list[dict]] = {}
        for i, m in enumerate(members):
            clusters.setdefault(find(i), []).append(m)
        groups.extend(clusters.values())
    return groups


def mean_values(entries: list[dict], rnd) -> dict:
    keys = {k for e in entries for k in e["food"]["v"]}
    out = {}
    for k in keys:
        xs = [e["food"]["v"][k] for e in entries if k in e["food"]["v"]]
        out[k] = rnd(sum(xs) / len(xs))
    return out


def most_common(values: list[float]) -> float | None:
    if not values:
        return None
    counts = Counter(values)
    best = max(counts.values())
    return min(v for v, n in counts.items() if n == best)


def display_name(entries: list[dict]) -> str:
    """Prefer a capitalised Turkish spelling that several entries share, without a pack size."""
    names = Counter(e["food"]["n"] for e in entries)

    def rank(n: str):
        return (n[:1].isupper(), names[n], bool(re.search("[çğıöşüÇĞİÖŞÜ]", n)), not SIZE_RE.search(fold(n)), -len(n))

    return max(names, key=rank)


def merge(members: list[dict], rnd) -> list[tuple[dict, str, list[dict]]]:
    """One group -> merged foods (usually one), each with how it was decided and its members."""
    ordered = sorted(members, key=lambda c: -c["score"])
    if len(ordered) == 1:
        return [(ordered[0]["food"], "single", ordered)]
    copies = {id(cp) for i, a in enumerate(ordered) for b in ordered[i + 1:] if (cp := scaled_copy(a, b))}
    kept = [c for c in ordered if id(c) not in copies]
    clusters = cluster(kept)
    largest = max(clusters, key=lambda cl: (len(cl), sum(x["score"] for x in cl)))
    n = len(kept)
    energies = [c["food"]["v"]["energy"] for c in kept]
    if len(largest) == n:
        method, chosen = ("agree" if n > 1 or not copies else "copy"), largest
    elif len(largest) >= 2 and 2 * len(largest) > n:
        method, chosen = "majority", largest
    elif min(energies) and max(energies) / min(energies) > 1.25:
        # Too far apart to be one product: keep each cluster as its own entry. Dropped copies'
        # barcodes go with the most reliable one, so scanning them still finds something.
        dropped = [c for c in ordered if id(c) in copies]
        return [(combine(cl, cl + (dropped if i == 0 else []), "split", rnd), "split", cl)
                for i, cl in enumerate(clusters)]
    elif kept[0]["score"] - kept[1]["score"] >= MARGIN:
        method, chosen = "picked", [kept[0]]
    else:
        method, chosen = "averaged", kept
    # Barcodes of copies and outliers still lead to this product.
    return [(combine(chosen, ordered, method, rnd), method, ordered)]


def combine(chosen: list[dict], everyone: list[dict], method: str, rnd) -> dict:
    """The merged entry: values from `chosen`, barcodes and pack sizes from `everyone`."""
    best = chosen[0]["food"]
    n = len(chosen)
    if method == "averaged":
        v = mean_values(chosen, rnd)
    else:
        v = dict(best["v"])
        for k, x in mean_values(chosen[1:], rnd).items():
            v.setdefault(k, x)

    food = {k: best[k] for k in ("id", "s", "src", "bc") if k in best}
    food["n"] = display_name(chosen)
    brands = [e["food"]["b"] for e in chosen if e["food"].get("b")]
    if brands:
        food["b"] = Counter(brands).most_common(1)[0][0]
    units = Counter(e["food"]["u"] for e in everyone)
    food["u"] = "ml" if units["ml"] > units["g"] else "g"
    if units["ml"]:
        food["d"] = 1
    for size in ("pk", "sv"):
        common = most_common([e["food"][size] for e in everyone if size in e["food"]])
        if common:
            food[size] = common
    food["v"] = v
    codes = [code for e in everyone for code in [e["food"]["bc"], *e["food"].get("bx", [])]]
    food["bx"] = [c for c in codes if c != food["bc"]]
    if method == "averaged":
        food["note"] = AVERAGED_NOTE.format(n=n)
    if not food["bx"]:
        del food["bx"]
    return food


def loose_key(key: str) -> str:
    tokens = [t for t in key.split() if t not in GENERIC]
    return " ".join(tokens or key.split())


def join_agreeing(results: list[tuple[dict, str, list[dict]]]) -> list[tuple[dict, str, list[dict]]]:
    """Second pass over products whose names match loosely. Branded products join when they
    share a brand and their values agree; an unbranded one joins a branded product only when
    exactly one agrees with it (an unbranded "Ayran" that fits both Sütaş and Eker stays apart)."""
    def brands(cl):
        return set().union(*(c["brands"] for r in cl for c in r[2]))

    ranked = sorted(results, key=lambda r: -max(c["score"] for c in r[2]))
    clusters: list[list[tuple[dict, str, list[dict]]]] = []
    for want_brand in (True, False):
        for r in (r for r in ranked if bool(brands([r])) == want_brand):
            agreeing = [cl for cl in clusters if agree(cl[0][0]["v"], r[0]["v"])]
            if want_brand:
                fits = [cl for cl in agreeing if brands(cl) & brands([r])]
            else:
                branded = [cl for cl in agreeing if brands(cl)]
                fits = branded if len(branded) == 1 else [cl for cl in agreeing if not brands(cl)]
            if fits:
                fits[0].append(r)
            else:
                clusters.append([r])
    out = []
    for cl in clusters:
        if len(cl) == 1:
            out.append(cl[0])
            continue
        food = {**cl[0][0], "v": dict(cl[0][0]["v"])}
        for other, _, _ in cl[1:]:
            for k, x in other["v"].items():
                food["v"].setdefault(k, x)
            for size in ("pk", "sv"):
                if size not in food and size in other:
                    food[size] = other[size]
            if not food.get("b") and other.get("b"):
                food["b"] = other["b"]
        involved = [c for r in cl for c in r[2]]
        food["n"] = display_name(involved)
        codes = [code for r in cl for code in [r[0]["bc"], *r[0].get("bx", [])]]
        food["bx"] = [c for c in codes if c != food["bc"]]
        out.append((food, "joined", involved))
    return out


def merge_duplicates(cands: list[dict], rnd) -> tuple[list[dict], list[tuple[str, list[dict], dict]]]:
    """Returns the merged foods and, for the report, (method, members, result) of every merged group."""
    by_loose: dict[str, list[dict]] = {}
    for c in cands:
        by_loose.setdefault(loose_key(c["key"]), []).append(c)
    foods, merged = [], []
    for members in by_loose.values():
        results = [r for g in group(members) for r in merge(g, rnd)]
        for food, method, involved in join_agreeing(results):
            foods.append(food)
            if method != "single":
                merged.append((method, involved, food))
    return foods, merged
