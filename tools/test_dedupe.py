"""Checks for tools/dedupe.py. Run: python -m unittest discover -s tools"""
import unittest

from dedupe import agree, merge_duplicates, name_key, brand_set, norm, reliability

rnd = lambda x: round(x, 2)  # noqa: E731


def cand(code, name, brand, v, score=1.0, u="g", pk=None):
    food = {"id": f"o{code}", "n": name, "s": "ready", "u": u, "src": "off", "bc": code, "v": v}
    if brand:
        food["b"] = brand
    if pk:
        food["pk"] = pk
    brands = brand_set(brand)
    return {"food": food, "brands": brands, "key": name_key(name, brands), "score": score}


WAFER = {"energy": 543, "protein": 6.5, "carbs": 58, "fat": 31}


class Keys(unittest.TestCase):
    def test_turkish_folding(self):
        self.assertEqual(norm("ÇİKOLATALI Gofret"), "cikolatali gofret")
        self.assertEqual(norm("Iğdır"), "igdir")

    def test_name_key_drops_brand_and_size(self):
        self.assertEqual(name_key("Ülker Çokokrem 400 g", brand_set("Ülker")), "cokokrem")
        self.assertEqual(name_key("Danette Çikolatalı Puding 8x100 G", brand_set("Danone")), "danette cikolatali puding")
        self.assertEqual(name_key("Ülker", brand_set("Ülker")), "ulker")

    def test_agreement_tolerance(self):
        self.assertTrue(agree(WAFER, {**WAFER, "carbs": 60}))
        self.assertFalse(agree(WAFER, {**WAFER, "fat": 25}))

    def test_reliability_rewards_signals(self):
        rich = {"completeness": "0.9", "image_nutrition_url": "x", "unique_scans_n": "100", "last_modified_t": "1797000000"}
        poor = {"completeness": "0.3", "data_quality_errors_tags": "en:energy-value-in-kcal-does-not-match"}
        self.assertGreater(reliability(rich, WAFER, now=1797000000), reliability(poor, WAFER, now=1797000000) + 3)


class Merge(unittest.TestCase):
    def test_agreeing_entries_become_one_with_all_barcodes(self):
        foods, merged = merge_duplicates([
            cand("1", "Çikolatalı Gofret", "Ülker", {**WAFER, "sugar": 38}, score=3, pk=36),
            cand("2", "çikolatalı gofret", "ülker", {**WAFER, "carbs": 60.4, "fiber": 2.4}, score=2, pk=36),
            cand("3", "Çikolatalı Gofret 36g", "Ulker", WAFER, score=1, pk=72),
        ], rnd)
        self.assertEqual(len(foods), 1)
        f = foods[0]
        self.assertEqual((f["bc"], sorted(f["bx"])), ("1", ["2", "3"]))
        self.assertEqual(f["n"], "Çikolatalı Gofret")
        self.assertEqual(f["v"]["carbs"], 58)  # most reliable entry's own value
        self.assertEqual(f["v"]["fiber"], 2.4)  # filled from the others
        self.assertEqual(f["pk"], 36)
        self.assertEqual(merged[0][0], "agree")

    def test_majority_outvotes_an_outlier(self):
        foods, merged = merge_duplicates([
            cand("1", "Ayran", "Sütaş", {"energy": 80, "protein": 1, "carbs": 2, "fat": 8}, score=5),
            cand("2", "Ayran", "Sütaş", {"energy": 33, "protein": 1.8, "carbs": 2.5, "fat": 1.7}, score=2),
            cand("3", "Ayran", "Sütaş", {"energy": 34, "protein": 1.8, "carbs": 2.6, "fat": 1.8}, score=1),
        ], rnd)
        self.assertEqual(merged[0][0], "majority")
        self.assertEqual(foods[0]["v"]["energy"], 33)

    def test_clear_reliability_lead_wins(self):
        foods, merged = merge_duplicates([
            cand("1", "Bitter", "Eti", {"energy": 550, "protein": 7, "carbs": 40, "fat": 38}, score=4),
            cand("2", "Bitter", "Eti", {"energy": 500, "protein": 6, "carbs": 50, "fat": 30}, score=2),
        ], rnd)
        self.assertEqual(merged[0][0], "picked")
        self.assertEqual(foods[0]["v"]["energy"], 550)
        self.assertNotIn("note", foods[0])

    def test_undecided_entries_are_averaged_with_a_note(self):
        foods, merged = merge_duplicates([
            cand("1", "Bitter", "Eti", {"energy": 550, "protein": 7, "carbs": 40, "fat": 38}, score=2.5),
            cand("2", "Bitter", "Eti", {"energy": 500, "protein": 6, "carbs": 50, "fat": 30}, score=2.0),
        ], rnd)
        self.assertEqual(merged[0][0], "averaged")
        self.assertEqual(foods[0]["v"]["energy"], 525)
        self.assertIn("ortalama", foods[0]["note"])

    def test_per_serving_copy_is_dropped(self):
        foods, merged = merge_duplicates([
            cand("1", "1927 Sütlü Çikolata", "Nestle", {"energy": 544, "protein": 9.2, "carbs": 52, "fat": 32.4}, score=3),
            cand("2", "1927 Sütlü Çikolata", "Nestle", {"energy": 136, "protein": 2.3, "carbs": 13, "fat": 8.1}, score=3),
        ], rnd)
        self.assertEqual(len(foods), 1)
        self.assertEqual(foods[0]["v"]["energy"], 544)
        self.assertEqual(foods[0]["bx"], ["2"])
        self.assertEqual(merged[0][0], "copy")

    def test_drink_copy_is_the_larger_one(self):
        foods, _ = merge_duplicates([
            cand("1", "Kola", "X", {"energy": 140, "protein": 0, "carbs": 35, "fat": 0}, score=3, u="ml"),
            cand("2", "Kola", "X", {"energy": 42, "protein": 0, "carbs": 10.6, "fat": 0}, score=2, u="ml"),
        ], rnd)
        self.assertEqual(foods[0]["v"]["energy"], 42)

    def test_far_apart_variants_stay_separate(self):
        foods, merged = merge_duplicates([
            cand("1", "Mayonez", "Tukaş", {"energy": 291, "protein": 0.2, "carbs": 6, "fat": 30}, score=3.8),
            cand("2", "Mayonez", "Tukaş", {"energy": 122, "protein": 1, "carbs": 7, "fat": 10}, score=3.4),
        ], rnd)
        self.assertEqual(sorted(f["v"]["energy"] for f in foods), [122, 291])
        self.assertEqual({m for m, _, _ in merged}, {"split"})

    def test_category_word_and_missing_brand_join_when_values_agree(self):
        foods, merged = merge_duplicates([
            cand("1", "Tutku", "Eti", {"energy": 507, "protein": 5, "carbs": 61, "fat": 26}, score=3),
            cand("2", "Tutku bisküvi", "ETİ", {"energy": 507, "protein": 5, "carbs": 61, "fat": 26}, score=2),
            cand("3", "Tutku", "", {"energy": 510, "protein": 5.4, "carbs": 61, "fat": 26}, score=1),
            cand("4", "Tutku bold", "Eti", {"energy": 499, "protein": 5, "carbs": 60, "fat": 26}, score=1),
        ], rnd)
        names = sorted(f["n"] for f in foods)
        self.assertEqual(names, ["Tutku", "Tutku bold"])
        tutku = next(f for f in foods if f["n"] == "Tutku")
        self.assertEqual(sorted([tutku["bc"], *tutku["bx"]]), ["1", "2", "3"])

    def test_loose_match_needs_agreeing_values(self):
        foods, _ = merge_duplicates([
            cand("1", "Ülker Çikolatalı Gofret", "Ülker", {"energy": 543, "protein": 6.5, "carbs": 58, "fat": 31}),
            cand("2", "Ülker Çikolatalı Kek", "Ülker", {"energy": 420, "protein": 5, "carbs": 55, "fat": 20}),
        ], rnd)
        self.assertEqual(len(foods), 2)

    def test_sizes_with_decimals_and_dots(self):
        self.assertEqual(name_key("2.5 LİTRE PEPSİ", brand_set("Pepsi")), "pepsi")
        self.assertEqual(name_key("Pepsi 330.ml", brand_set("Pepsi")), "pepsi")
        self.assertEqual(name_key("Pepsi 1litre", brand_set("Pepsi")), "pepsi")

    def test_different_brands_stay_apart(self):
        foods, _ = merge_duplicates([
            cand("1", "Ayran", "Sütaş", {"energy": 33, "protein": 1.8, "carbs": 2.5, "fat": 1.7}),
            cand("2", "Ayran", "Eker", {"energy": 33, "protein": 1.8, "carbs": 2.5, "fat": 1.7}),
            cand("3", "Ayran", "", {"energy": 33, "protein": 1.8, "carbs": 2.5, "fat": 1.7}),
        ], rnd)
        self.assertEqual(len(foods), 3)


if __name__ == "__main__":
    unittest.main()
