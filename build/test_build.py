#!/usr/bin/env python3
"""Run with: python3 build/test_build.py"""
import json
import re
import subprocess
import sys
import shutil
import tempfile
import unittest
from pathlib import Path

import yaml

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build  # noqa: E402

CONCEPTS = [
    {"id": "a", "corner": "community", "meaning": "A."},
    {"id": "b", "corner": "community", "meaning": "B."},
    {"id": "c", "corner": "knowledge", "meaning": "C."},
]


def entry(concept, form, **over):
    e = {"concept": concept, "form": form, "text": "" if form == "none" else "x", "literal": "",
         "example": "", "audio": "", "source": "Some Dictionary", "confidence": "high"}
    e.update(over)
    return e


def lang(code, a, b, c):
    return {"language": code, "code": code, "group": "major",
            "entries": [entry("a", a), entry("b", b), entry("c", c)]}


class Scoring(unittest.TestCase):
    def setUp(self):
        self.data = build.compute(CONCEPTS, [
            lang("xx", "word", "phrase", "none"),
            lang("yy", "word", "none", "word"),
            lang("zz", "word", "none", "phrase"),
        ])["languages"]

    def test_word_one_phrase_half_none_zero(self):
        corner = self.data["xx"]["corners"]["community"]
        self.assertEqual((corner["points"], corner["possible"], corner["score"]), (1.5, 2, 75.0))
        self.assertEqual(self.data["xx"]["corners"]["knowledge"]["score"], 0.0)

    def test_counted_lists_the_corner_concepts(self):
        self.assertEqual(self.data["xx"]["corners"]["community"]["counted"], ["a", "b"])

    def test_language_notes_are_carried_over(self):
        with_note = lang("xx", "word", "word", "word")
        with_note["notes"] = "A note."
        out = build.compute(CONCEPTS, [with_note, lang("yy", "word", "word", "word")])["languages"]
        self.assertEqual(out["xx"]["notes"], "A note.")
        self.assertEqual(out["yy"]["notes"], "")

    def test_empty_corner_has_no_score(self):
        self.assertIsNone(self.data["xx"]["corners"]["respect"]["score"])

    def test_gaps_need_a_word_elsewhere(self):
        self.assertEqual(self.data["xx"]["gaps"], ["c"])  # b: nobody else has a word
        self.assertEqual(self.data["zz"]["gaps"], ["c"])  # phrase counts as a gap

    def test_gives_allow_at_most_one_other_word(self):
        self.assertEqual(self.data["yy"]["gives"], ["c"])  # a: two others have a word
        self.assertEqual(build.compute(CONCEPTS, [
            lang("xx", "word", "none", "none"),
            lang("yy", "word", "none", "none"),
        ])["languages"]["xx"]["gives"], ["a"])


def reviewed_lang(code, *entries):
    return {"language": code, "code": code, "group": "major", "reviewed": True,
            "reviewed_on": "2026-11-05", "entries": list(entries)}


class ReviewedPoints(unittest.TestCase):
    def points(self, form, **over):
        return build.score_entry(entry("a", form, **over), True)

    def test_everyday_or_legal_word_is_one(self):
        self.assertEqual(self.points("word", status="everyday"), (1.0, "everyday"))
        self.assertEqual(self.points("word", naming="legal", status="legal"), (1.0, "legal"))

    def test_compound_with_a_headword_is_one(self):
        self.assertEqual(self.points("word", naming="compound", status="everyday")[0], 1.0)

    def test_everyday_loan_is_one(self):
        self.assertEqual(self.points("word", naming="loan", status="everyday")[0], 1.0)

    def test_fixed_phrase_is_half(self):
        self.assertEqual(self.points("phrase", naming="phrase", status="everyday"), (0.5, "everyday"))

    def test_lower_statuses_are_half(self):
        for status in ("regional", "historical", "learned", "specialist", "loaded", "borrowed", "new"):
            self.assertEqual(self.points("word", status=status), (0.5, status))

    def test_a_status_also_lowers_a_compound(self):
        self.assertEqual(self.points("word", naming="compound", status="specialist")[0], 0.5)

    def test_regional_naming_is_half(self):
        self.assertEqual(self.points("word", naming="regional", status="everyday")[0], 0.5)

    def test_partial_match_is_half(self):
        self.assertEqual(self.points("word", status="everyday", match="partial")[0], 0.5)

    def test_none_is_zero(self):
        self.assertEqual(self.points("none", naming="none"), (0.0, "none"))

    def test_generic_match_is_zero(self):
        self.assertEqual(self.points("word", status="everyday", match="generic"), (0.0, "generic"))

    def test_unverified_is_zero(self):
        self.assertEqual(self.points("word", status="everyday", source="unverified", confidence="low"),
                         (0.0, "needs-checking"))
        self.assertEqual(self.points("none", source="unverified", confidence="low"),
                         (0.0, "needs-checking"))

    def test_status_defaults_to_unreviewed_which_earns_nothing(self):
        self.assertEqual(self.points("word"), (0.0, "needs-checking"))


class NotReviewedPoints(unittest.TestCase):
    def test_old_points_whatever_the_tags_say(self):
        self.assertEqual(build.score_entry(entry("a", "word"), False), (1.0, "unreviewed"))
        self.assertEqual(build.score_entry(entry("a", "phrase"), False), (0.5, "unreviewed"))
        self.assertEqual(build.score_entry(entry("a", "none"), False), (0.0, "none"))
        self.assertEqual(build.score_entry(entry("a", "word", status="regional"), False)[0], 1.0)
        self.assertEqual(build.score_entry(entry("a", "word", match="generic"), False)[0], 1.0)
        self.assertEqual(build.score_entry(entry("a", "word", source="unverified"), False)[0], 1.0)


class Corners(unittest.TestCase):
    CONCEPTS = [
        {"id": "a", "corner": "community", "meaning": "A."},
        {"id": "b", "corner": "community", "meaning": "B."},
        {"id": "h", "corner": "community", "meaning": "H.", "source_lang": "xx"},
        {"id": "r", "corner": "community", "meaning": "R.", "kind": "rivalry"},
        {"id": "s", "corner": "community", "meaning": "S.", "kind": "rivalry", "source_lang": "xx"},
    ]

    def setUp(self):
        words = [entry(c["id"], "word", status="everyday") for c in self.CONCEPTS]
        reviewed = reviewed_lang("xx", *words)
        reviewed["entries"][1] = entry("b", "word", status="regional")
        other = {"language": "yy", "code": "yy", "group": "major",
                 "entries": [entry(c["id"], "word" if c["id"] != "b" else "none")
                             for c in self.CONCEPTS]}
        self.data = build.compute(self.CONCEPTS, [reviewed, other])["languages"]
        self.xx = self.data["xx"]["corners"]["community"]
        self.yy = self.data["yy"]["corners"]["community"]

    def test_home_concept_is_not_counted_in_its_own_language(self):
        self.assertEqual(self.xx["counted"], ["a", "b"])
        self.assertEqual(self.xx["home"], ["h"])
        self.assertEqual(self.data["xx"]["home"], ["h"])
        self.assertEqual((self.xx["points"], self.xx["possible"], self.xx["score"]), (1.5, 2, 75.0))

    def test_home_concept_counts_in_other_languages(self):
        self.assertEqual(self.yy["counted"], ["a", "b", "h"])
        self.assertEqual(self.yy["home"], [])
        self.assertEqual((self.yy["points"], self.yy["possible"]), (2.0, 3))

    def test_rivalry_concepts_are_in_no_corner(self):
        for corner in (self.xx, self.yy):
            self.assertFalse({"r", "s"} & set(corner["counted"] + corner["home"]))
        self.assertEqual(self.data["xx"]["rivalry"], ["r", "s"])
        self.assertEqual(self.data["yy"]["rivalry"], ["r", "s"])

    def test_rivalry_concepts_stay_out_of_gaps_and_gives(self):
        out = build.compute(self.CONCEPTS, [
            reviewed_lang("xx", *[entry(c["id"], "none") for c in self.CONCEPTS]),
            {"language": "yy", "code": "yy", "group": "major",
             "entries": [entry(c["id"], "word") for c in self.CONCEPTS]},
        ])["languages"]
        self.assertEqual(out["xx"]["gaps"], ["a", "b", "h"])
        self.assertEqual(out["yy"]["gives"], ["a", "b", "h"])

    def test_x_of_y_concepts_with_a_status_breakdown(self):
        self.assertEqual(self.xx["named"], 2)
        self.assertEqual(self.xx["summary"], "2 of 2 concepts")
        self.assertEqual(self.xx["statuses"], {"everyday": 1, "regional": 1})
        self.assertEqual(self.yy["summary"], "2 of 3 concepts")
        self.assertEqual(self.yy["statuses"], {"unreviewed": 2, "none": 1})

    def test_breakdown_covers_every_counted_concept(self):
        for corner in (self.xx, self.yy):
            self.assertEqual(sum(corner["statuses"].values()), corner["possible"])

    def test_entries_carry_their_points_and_role(self):
        entries = {e["concept"]: e for e in self.data["xx"]["entries"]}
        self.assertEqual((entries["a"]["points"], entries["a"]["scoring"]), (1.0, "counted"))
        self.assertEqual((entries["b"]["points"], entries["b"]["status"]), (0.5, "regional"))
        self.assertEqual(entries["h"]["scoring"], "home")
        self.assertEqual(entries["s"]["scoring"], "rivalry")
        others = {e["concept"]: e for e in self.data["yy"]["entries"]}
        self.assertEqual(others["a"]["status"], "unreviewed")

    def test_review_mark_reaches_the_output(self):
        self.assertEqual((self.data["xx"]["reviewed"], self.data["xx"]["reviewed_on"]),
                         (True, "2026-11-05"))
        self.assertEqual((self.data["yy"]["reviewed"], self.data["yy"]["reviewed_on"]), (False, ""))


class Validation(unittest.TestCase):
    IDS = ["a", "b", "c"]

    def problems(self, doc):
        return build.validate_language("xx.yaml", doc, self.IDS)

    def test_valid(self):
        self.assertEqual(self.problems(lang("xx", "word", "phrase", "none")), [])

    def test_notes_must_be_text(self):
        doc = lang("xx", "word", "phrase", "none")
        doc["notes"] = ["not", "text"]
        self.assertTrue(any("notes must be" in p for p in self.problems(doc)))

    def test_unknown_concept(self):
        doc = lang("xx", "word", "word", "word")
        doc["entries"][0]["concept"] = "nope"
        self.assertTrue(any("unknown concept" in p for p in self.problems(doc)))

    def test_missing_concept_entry(self):
        doc = lang("xx", "word", "word", "word")
        doc["entries"].pop()
        self.assertTrue(any("no entry for concept 'c'" in p for p in self.problems(doc)))

    def test_missing_field(self):
        doc = lang("xx", "word", "word", "word")
        del doc["entries"][0]["source"]
        self.assertTrue(any("missing field(s) source" in p for p in self.problems(doc)))

    def test_bad_enums(self):
        doc = lang("xx", "word", "word", "word")
        doc["group"] = "minor"
        doc["entries"][0]["form"] = "sentence"
        doc["entries"][1]["confidence"] = "sure"
        found = "\n".join(self.problems(doc))
        for text in ("bad group", "bad form", "bad confidence"):
            self.assertIn(text, found)

    def test_unverified_must_be_low(self):
        doc = lang("xx", "word", "word", "word")
        doc["entries"][0]["source"] = "unverified"
        self.assertTrue(any("must have confidence low" in p for p in self.problems(doc)))

    def test_text_must_match_form(self):
        doc = lang("xx", "word", "none", "word")
        doc["entries"][0]["text"] = ""
        doc["entries"][1]["text"] = "x"
        found = "\n".join(self.problems(doc))
        self.assertIn("text is empty", found)
        self.assertIn("text is set", found)

    def test_bad_corner(self):
        problems = build.validate_concepts({"concepts": [{"id": "a", "corner": "x", "meaning": "m"}]})
        self.assertTrue(any("unknown corner" in p for p in problems))


class OptionalFields(unittest.TestCase):
    IDS = ["a", "b", "c"]

    def found(self, doc):
        return "\n".join(build.validate_language("xx.yaml", doc, self.IDS))

    def doc(self, form="word", **over):
        doc = lang("xx", "word", "word", "word")
        doc["entries"][0] = entry("a", form, **over)
        return doc

    def test_valid_tags(self):
        alternative = {"text": "y", "naming": "loan", "status": "historical", "variety": "AT",
                       "note": "A note.", "source": "unverified"}
        doc = self.doc(naming="compound", status="regional", variety="Münsterland",
                       dictionary="DWDS, checked 2026-11-05", alternatives=[alternative],
                       biography="kollaboration", match="partial")
        self.assertEqual(self.found(doc), "")

    def test_bad_tags(self):
        found = self.found(self.doc(naming="idiom", status="rare", variety="", dictionary="",
                                    biography="Not An Id", match="loose"))
        for text in ("bad naming", "bad status", "variety must be", "dictionary must",
                     "biography must", "bad match"):
            self.assertIn(text, found)

    def test_naming_must_fit_the_form(self):
        self.assertIn("needs form word", self.found(self.doc("phrase", naming="compound")))
        self.assertIn("needs form phrase", self.found(self.doc("word", naming="phrase")))
        self.assertIn("go together", self.found(self.doc("word", naming="none")))
        self.assertIn("go together", self.found(self.doc("none", naming="regional")))
        self.assertEqual(self.found(self.doc("phrase", naming="regional")), "")
        self.assertEqual(self.found(self.doc("none", naming="none")), "")

    def test_notes_must_be_text(self):
        self.assertEqual(self.found(self.doc(note="A note.", gap_note="A gap.")), "")
        found = self.found(self.doc(note="", gap_note=" "))
        self.assertIn("note must be", found)
        self.assertIn("gap_note must be", found)

    def test_match_needs_text(self):
        self.assertIn("match needs", self.found(self.doc("none", match="generic")))

    def test_bad_alternatives(self):
        self.assertIn("must be a list", self.found(self.doc(alternatives="x")))
        found = self.found(self.doc(alternatives=["x", {"naming": "idiom", "status": "rare", "x": 1}]))
        for text in ("#1 is not a mapping", "text is empty", "source is empty", "bad naming",
                     "bad status", "unknown field(s) x"):
            self.assertIn(text, found)

    def test_review_mark(self):
        def problems(**fields):
            return "\n".join(build.validate_review("xx.yaml", fields))
        self.assertEqual(problems(), "")
        self.assertEqual(problems(reviewed=False), "")
        self.assertEqual(problems(reviewed=True, reviewed_on="2026-11-05"), "")
        self.assertIn("must be true or false", problems(reviewed="yes"))
        self.assertIn("needs reviewed_on", problems(reviewed=True))
        self.assertIn("reviewed is not true", problems(reviewed_on="2026-11-05"))
        self.assertIn("quoted date", problems(reviewed=True, reviewed_on="soon"))

    def test_concept_fields(self):
        def problems(**fields):
            concept = {"id": "a", "corner": "community", "meaning": "m", **fields}
            return "\n".join(build.validate_concepts({"concepts": [concept]}))
        self.assertEqual(problems(source_lang="de", kind="rivalry"), "")
        self.assertIn("bad kind", problems(kind="envy"))
        self.assertIn("source_lang must be", problems(source_lang=""))
        self.assertIn("unknown field(s) x", problems(x=1))

    def test_source_lang_must_be_a_language(self):
        concepts = [{"id": "a", "source_lang": "xx"}, {"id": "b"}]
        self.assertEqual(build.validate_source_langs(concepts, {"xx"}), [])
        self.assertEqual(len(build.validate_source_langs(concepts, {"yy"})), 1)


class Load(unittest.TestCase):
    def test_reports_every_problem_from_disk(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "data" / "languages").mkdir(parents=True)
            (root / "data" / "concepts.yaml").write_text(yaml.safe_dump({"concepts": CONCEPTS}))
            bad = lang("xx", "word", "word", "word")
            bad["entries"][0]["form"] = "sentence"
            bad["entries"][1]["confidence"] = "sure"
            (root / "data" / "languages" / "xx.yaml").write_text(yaml.safe_dump(bad))
            with self.assertRaises(build.DataError) as ctx:
                build.load(root)
            self.assertEqual(len(ctx.exception.problems), 2)


class RealData(unittest.TestCase):
    def test_repository_data_is_valid(self):
        concepts, languages = build.load(build.ROOT)
        self.assertEqual(len(concepts), 60)
        for corner in build.CORNERS:
            self.assertEqual(sum(1 for c in concepts if c["corner"] == corner), 10)
        self.assertEqual({l["code"] for l in languages}, {"de", "en", "vi", "qu"})

    def test_home_and_rivalry_concepts_match_the_spec(self):
        concepts, languages = build.load(build.ROOT)
        home = {}
        for c in concepts:
            if "source_lang" in c:
                home.setdefault(c["source_lang"], set()).add(c["id"])
        self.assertEqual(home, {
            "de": {"common-land", "cooperative-business", "rivalry-competition", "joy-at-misfortune",
                   "longing-for-far-places", "sheltered-warmth", "embarrassment-for-others",
                   "end-of-working-day", "supposedly", "probably"},
            "qu": {"unpaid-community-work-day", "reciprocal-labour-exchange"},
            "vi": {"older-sibling-address"},
        })
        self.assertEqual({c["id"] for c in concepts if c.get("kind") == "rivalry"},
                         {"rivalry-competition", "neighbour-success-envy"})

    def test_only_german_is_reviewed(self):
        _, languages = build.load(build.ROOT)
        self.assertEqual({l["code"]: l.get("reviewed", False) for l in languages},
                         {"de": True, "en": False, "vi": False, "qu": False})

    def test_written_data_json_is_up_to_date(self):
        concepts, languages = build.load(build.ROOT)
        written = json.loads((build.ROOT / "site" / "data.json").read_text(encoding="utf-8"))
        self.assertEqual(written, json.loads(json.dumps(build.compute(concepts, languages))))


class Site(unittest.TestCase):
    BANNER = ('<p class="pilot-banner">Pilot: scores are being revised. German reviewed 5 Nov 2026; '
              'English, Vietnamese and Quechua not yet.</p>')
    INDEX_BANNER = ('<p class="pilot-banner">Full index: German is the reviewed language. All other languages are '
                    'machine-classified with Jev, checked by sample.</p>')

    def test_every_page_has_the_banner_above_the_content(self):
        pages = sorted((build.ROOT / "site").glob("*.html"))
        self.assertTrue(pages)
        for page in pages:
            html = page.read_text(encoding="utf-8")
            self.assertEqual(html.count(self.BANNER), 1, page.name)
            self.assertLess(html.index(self.BANNER), html.index("<main"), page.name)
            self.assertEqual(html.count(self.INDEX_BANNER), 1, page.name)

    def test_the_site_says_gaps(self):
        for path in (build.ROOT / "site").iterdir():
            if path.is_file() and path.suffix not in {".png", ".ico", ".jpg", ".webp", ".woff2"}:  # images carry no copy
                self.assertNotIn("missing", path.read_text(encoding="utf-8").lower(), path.name)
        # Index data holds dictionary text: the word itself is banned there, "dismissing" is not.
        for path in (build.ROOT / "site" / "index-data").rglob("*"):
            if path.is_file():
                self.assertIsNone(re.search(rb"\bmissing\b", path.read_bytes(), re.I), path.name)


class GapsAndGives(unittest.TestCase):
    def reviewed(self, a, **over):
        doc = lang("xx", a, "none", "none")
        doc.update(reviewed=True, reviewed_on="2026-11-05")
        doc["entries"][0].update(status="everyday", **over)
        return doc

    def test_a_generic_word_does_not_hold_the_concept(self):
        out = build.compute(CONCEPTS, [self.reviewed("word", match="generic"),
                                       lang("yy", "word", "none", "none")])["languages"]
        self.assertFalse(out["xx"]["entries"][0]["holds_word"])
        self.assertEqual(out["xx"]["gaps"], ["a"])
        self.assertEqual(out["yy"]["gives"], ["a"])  # the generic word is no rival

    def test_a_not_reviewed_word_holds_the_concept_whatever_it_earns(self):
        out = build.compute(CONCEPTS, [lang("yy", "word", "none", "none")])["languages"]
        self.assertTrue(out["yy"]["entries"][0]["holds_word"])

    def test_a_gap_note_makes_a_gap_even_with_a_word(self):
        out = build.compute(CONCEPTS, [self.reviewed("word", gap_note="Not nationwide."),
                                       lang("yy", "none", "none", "none")])["languages"]
        self.assertEqual(out["xx"]["gaps"], ["a"])
        self.assertEqual(out["xx"]["gives"], [])

    def test_entries_carry_their_breakdown_key(self):
        out = build.compute(CONCEPTS, [self.reviewed("word", match="generic")])["languages"]
        self.assertEqual(out["xx"]["entries"][0]["breakdown"], "generic")

    def test_gives_groups_keep_coinages_apart_from_loans(self):
        item = {"word": "w", "status": "new"}
        where = {"layers": [
            {"id": "borrowed-coined", "items": [item, {"word": "loan", "status": "borrowed"}]},
            {"id": "regional", "items": [{"word": "r", "status": "regional"}]},
            {"id": "everyday", "items": [{"word": "e", "status": "everyday"}]},
        ]}
        groups = build.gives_words(where)
        self.assertEqual([g["id"] for g in groups], ["regional", "coinages"])
        self.assertEqual(groups[1]["items"], [item])
        self.assertEqual(build.gives_words(None), [])

    def test_the_real_data(self):
        concepts, languages = build.load(build.ROOT)
        out = build.compute(concepts, languages)["languages"]
        de = out["de"]
        self.assertTrue(all(c.get("short") for c in concepts))
        self.assertIn("unpaid-community-work-day", de["gaps"])
        self.assertIn("reciprocal-labour-exchange", de["gaps"])
        self.assertFalse(set(de["gaps"]) & set(de["gives"]))
        for concept in ("joy-at-misfortune", "longing-for-far-places", "sheltered-warmth",
                        "embarrassment-for-others"):
            self.assertIn(concept, de["gives"])
        self.assertEqual([g["title"] for g in de["where_it_lives"]["gives"]],
                         ["Institution words", "Regional words", "New coinages"])
        self.assertIsNone(out["en"]["where_it_lives"])


class Pages(unittest.TestCase):
    def test_the_profile_headings_are_in_the_script(self):
        script = (build.ROOT / "site" / "app.js").read_text(encoding="utf-8")
        for text in ("How German names cooperation", "Rivalry words", "Where German cooperation lives",
                     "Word biographies", "Reclaimable words", "No positive everyday word for "):
            self.assertIn(f'"{text}"', script)

    def test_every_page_loads_the_same_asset_version(self):
        # Cloudflare caches app.js and style.css but not the HTML: the version is what makes a deploy show.
        versions = set()
        for page in (build.ROOT / "site").glob("*.html"):
            text = page.read_text(encoding="utf-8")
            found = re.findall(r'(?:href|src)="/?(?:style\.css|app\.js)\?v=([0-9]+)"', text)
            self.assertEqual(len(found), 2, page.name)
            versions.update(found)
        self.assertEqual(len(versions), 1)

    def test_the_pages_fit_a_phone(self):
        # No browser here can render 360 px, so this reads the CSS and pages: nothing wider than a phone outside a media query.
        css = (build.ROOT / "site" / "style.css").read_text(encoding="utf-8")
        script = (build.ROOT / "site" / "app.js").read_text(encoding="utf-8")
        base = re.split(r"@media \(min-width", css)
        for part in base[:1] + [p.split("}\n}", 1)[-1] for p in base[1:]]:
            for value, unit in re.findall(r"(?<![-\w])(?:min-)?width:\s*([0-9.]+)(px|rem)", part):
                self.assertLessEqual(float(value) * (16 if unit == "rem" else 1), 360, value)
        self.assertRegex(css, r"\.scroll-x\s*\{[^}]*overflow-x:\s*auto")
        self.assertEqual(script.count('"table",\n      { class: "index-table" }'), script.count('{ class: "scroll-x", tabindex: "0", role: "region", "aria-label": "') - 1)
        for rule in (".index-select", ".index-button", ".profile-tab"):
            self.assertRegex(css, re.escape(rule) + r"\s*\{[^}]*min-height:\s*2\.75rem")
        self.assertRegex(css, r"\.index-word\s*\{[^}]*overflow-wrap:\s*anywhere")
        for page in (build.ROOT / "site").glob("*.html"):
            self.assertIn('content="width=device-width, initial-scale=1"', page.read_text(encoding="utf-8"), page.name)

    def test_index_data_is_within_its_limits(self):
        root = build.ROOT / "site" / "index-data"
        sizes = [p.stat().st_size for p in root.rglob("*") if p.is_file()]
        self.assertLess(max(sizes), 1_100_000)
        self.assertLess(sum(sizes), 160_000_000)
        first = sum((build.ROOT / "site" / n).stat().st_size for n in ("app.js", "style.css"))
        first += (root / "manifest.json").stat().st_size + (root / "map-land.svg").stat().st_size
        self.assertLess(first, 500_000)

    def test_methods_covers_the_spec(self):
        page = (build.ROOT / "site" / "methods.html").read_text(encoding="utf-8")
        for text in ("<h2>Statuses</h2>", "<h2>Home concepts</h2>", "<h2>Rivalry words</h2>",
                     "<h2>Dictionary dating</h2>", "count spellings, not senses",
                     "need a login since 8 June 2026", 'href="https://www.dwds.de/d/plot"',
                     '>https://www.dwds.de/d/plot</a>',  # shown as text, not only in the href
                     "keep the old points"):
            self.assertIn(text, page)
        self.assertNotIn("<strong>Word:</strong> 1 point", page)  # the old rule as the rule for all
        self.assertIn('id="site-footer"', page)
        self.assertIn("footer.c2-innovate.de/c2-footer.js", page)

    @unittest.skipUnless(shutil.which("node"), "needs node")
    def test_the_pages_render(self):
        done = subprocess.run(["node", str(build.ROOT / "build" / "test_site.mjs")],
                              capture_output=True, text=True)
        self.assertEqual(done.returncode, 0, done.stdout + done.stderr)


class GermanRetags(unittest.TestCase):
    """Spec section 3, checked against the real data."""

    @classmethod
    def setUpClass(cls):
        concepts, languages = build.load(build.ROOT)
        cls.de = build.compute(concepts, languages)["languages"]["de"]
        cls.entries = {e["concept"]: e for e in cls.de["entries"]}

    def points(self, concept):
        return self.entries[concept]["points"]

    def test_points_from_the_spec(self):
        expected = {
            "unpaid-community-work-day": 0.5, "reciprocal-labour-exchange": 0,
            "mutual-aid-in-crisis": 1, "pooling-money-for-a-cause": 1,
            "person-through-others": 0, "sharing-out-harvest": 0, "in-group-out-group": 0.5,
            "neighbour-as-obligation": 0.5, "kinship-belonging": 0.5,
            "child-in-laws-parents": 0.5, "people-you-eat-with": 0.5,
            "obligation-of-gratitude": 0.5, "self-lowering-apology": 0.5,
            "title-instead-of-name": 0.5, "named-meal-rest-times": 1,
            "landscape-directions": 0.5, "teaching-by-an-elder": 0.5, "seen-with-own-eyes": 0.5,
        }
        self.assertEqual({c: self.points(c) for c in expected}, expected)

    def test_every_entry_has_a_dictionary_source(self):
        self.assertEqual([c for c, e in self.entries.items() if not e.get("dictionary")], [])

    def test_unchecked_entries_score_nothing_and_say_so(self):
        for concept, e in self.entries.items():
            with_text_unreviewed = e["form"] != "none" and e["status"] == "unreviewed"
            if e["source"] == "unverified" or with_text_unreviewed:
                self.assertEqual(e["points"], 0, concept)
                self.assertTrue(e.get("note", "").startswith("Needs checking"), concept)

    def test_every_entry_with_text_has_a_status(self):
        self.assertEqual([c for c, e in self.entries.items()
                          if e["form"] != "none" and e["status"] == "unreviewed"], [])

    def test_tacit_know_how_is_a_partial_loan(self):
        e = self.entries["tacit-know-how"]
        self.assertEqual((e["text"], e["status"], e["points"]), ("Know-how", "borrowed", 0.5))
        self.assertTrue(e["alternatives"][0]["note"].startswith("Needs checking"))

    def test_biographies(self):
        found = {c: e["biography"] for c, e in self.entries.items() if "biography" in e}
        self.assertEqual(found, {"unpaid-community-work-day": "gemeinwerk",
                                 "common-land": "allmende", "cooperative-business": "genosse"})

    def test_listed_alternatives(self):
        def texts(concept):
            return [a["text"] for a in self.entries[concept]["alternatives"]]
        self.assertEqual(texts("unpaid-community-work-day"), [
            "Rama dama", "Subbotnik", "Hand- und Spanndienste", "Dreck-weg-Tag"])
        self.assertEqual(texts("reciprocal-labour-exchange"), [
            "Hilfe auf Gegenseitigkeit", "Tauschring", "Muskelhypothek"])
        self.assertEqual(texts("common-land"), ["Gemeindeland", "Gemeingut", "Commons"])
        self.assertEqual(texts("named-meal-rest-times"), ["Brotzeit"])

    def test_gap_notes_reach_the_output(self):
        self.assertIn("nationwide", self.entries["unpaid-community-work-day"]["gap_note"])


class WhereItLives(unittest.TestCase):
    ITEM = {"word": "Verein", "gloss": "club", "status": "everyday", "variety": "DE",
            "source": "https://example.org/verein"}

    def doc(self, **item_over):
        return {"language": "de", "checked": "2026-11-05", "intro": "Intro.",
                "layers": [{"id": "everyday", "title": "Everyday", "summary": "Frequent.",
                            "items": [{**self.ITEM, **item_over}]}]}

    def problems(self, doc):
        return build.validate_where("where-it-lives/de.yaml", doc, {"de"})

    def test_valid(self):
        self.assertEqual(self.problems(self.doc()), [])
        self.assertEqual(self.problems(self.doc(figure="1 club", note="A note.")), [])
        self.assertEqual(self.problems(self.doc(source="unverified")), [])

    def test_every_item_field_is_required(self):
        for field in build.WHERE_ITEM_FIELDS:
            item = {k: v for k, v in self.ITEM.items() if k != field}
            doc = self.doc()
            doc["layers"][0]["items"] = [item]
            self.assertTrue(any(field in p for p in self.problems(doc)), field)

    def test_bad_items(self):
        self.assertTrue(self.problems(self.doc(status="famous")))
        self.assertTrue(self.problems(self.doc(source="a book I remember")))
        self.assertTrue(self.problems(self.doc(points=1)))
        self.assertTrue(self.problems(self.doc(figure="")))

    def test_bad_documents(self):
        self.assertTrue(self.problems([]))
        self.assertTrue(self.problems({**self.doc(), "checked": "soon"}))
        self.assertTrue(self.problems({**self.doc(), "language": "en"}))
        self.assertTrue(build.validate_where("where-it-lives/xx.yaml", {**self.doc(), "language": "xx"}, {"de"}))
        doc = self.doc()
        doc["layers"] *= 2
        self.assertEqual(len(self.problems(doc)), 2)  # the layer id and the word repeat

    def test_real_file_has_every_layer_and_required_item_fields(self):
        concepts, languages = build.load(build.ROOT)
        where = build.compute(concepts, languages)["languages"]["de"]["where_it_lives"]
        self.assertEqual([l["id"] for l in where["layers"]], [
            "everyday", "learned-appeal", "legal-institutional", "regional",
            "lost-revived-historical", "loaded", "borrowed-coined"])
        for layer in where["layers"]:
            self.assertTrue(layer["items"])
            for item in layer["items"]:
                for field in build.WHERE_ITEM_FIELDS:
                    self.assertTrue(item[field].strip(), item["word"])

    def test_figures_from_the_digest(self):
        text = (build.ROOT / "data" / "where-it-lives" / "de.yaml").read_text(encoding="utf-8")
        for figure in ("628,992", "21 million", "30 Nov 2016", "1 million", "36.7%", "35% (2025)"):
            self.assertIn(figure, text)

    def test_shared_words_agree_with_the_german_entries(self):
        concepts, languages = build.load(build.ROOT)
        de = next(l for l in languages if l["code"] == "de")
        statuses = {e["text"]: e["status"] for e in de["entries"] if e["form"] != "none"}
        for layer in de["where_it_lives"]["layers"]:
            for item in layer["items"]:
                if item["word"] in statuses:
                    self.assertEqual(item["status"], statuses[item["word"]], item["word"])

    def test_it_is_not_scored(self):
        concepts, languages = build.load(build.ROOT)
        de = next(l for l in languages if l["code"] == "de")
        self.assertIn("where_it_lives", de)

        def scores(langs):
            out = build.compute(concepts, langs)["languages"]
            return {code: {k: v for k, v in lang.items() if k != "where_it_lives"}
                    for code, lang in out.items()}

        with_it = scores(languages)
        emptied = {**de["where_it_lives"], "layers": [{"id": "x", "title": "X", "summary": "X.", "items": [
            {**self.ITEM, "status": "loaded"}]}]}
        without_it = [{k: v for k, v in l.items() if k != "where_it_lives"} for l in languages]
        changed = [{**l, "where_it_lives": emptied} if l["code"] == "de" else l for l in languages]
        self.assertEqual(with_it, scores(without_it))
        self.assertEqual(with_it, scores(changed))

    def test_words_without_a_dictionary_entry_stay_unreviewed(self):
        concepts, languages = build.load(build.ROOT)
        de = next(l for l in languages if l["code"] == "de")
        found = [item["word"] for layer in de["where_it_lives"]["layers"] for item in layer["items"]
                 if item["status"] == "unreviewed"]
        self.assertEqual(found, ["Energiegenossenschaft", "Genossenschaftsidee"])

    def test_other_languages_have_none(self):
        concepts, languages = build.load(build.ROOT)
        out = build.compute(concepts, languages)["languages"]
        self.assertIsNone(out["en"]["where_it_lives"])

    def test_the_page_has_the_heading(self):
        script = (build.ROOT / "site" / "app.js").read_text(encoding="utf-8")
        self.assertIn('"Where German cooperation lives"', script)


class Biographies(unittest.TestCase):
    IDS = build.BIOGRAPHY_ORDER
    URL = "https://example.org/a"

    def doc(self, **over):
        doc = {
            "id": "kollaboration", "language": "de", "checked": "2026-11-05",
            "headword": "Kollaboration", "gloss": "word " * 160,
            "senses": [{"word": "Kollaboration", "text": "Working together.", "label": "no label",
                        "dictionary": "DWDS", "source": self.URL}],
            "timeline": [{"date": "1940", "event": "An event.", "source": self.URL}],
            "political_life": [{"value": "regime use", "note": "A note.", "source": self.URL}],
            "today": {"status": "loaded", "frequency": "Rare.", "note": "A note."},
            "related": [{"word": "Kooperation", "note": "A note.", "source": "unverified"}],
            "sources": [{"title": "A", "url": self.URL, "via": "checked", "checked": "2026-11-05"}],
            "confidence": "high",
        }
        doc.update(over)
        return doc

    def problems(self, doc, name="biographies/de/kollaboration.yaml"):
        return build.validate_biography(name, doc, {"de"})

    def test_valid(self):
        self.assertEqual(self.problems(self.doc()), [])
        self.assertEqual(self.problems(self.doc(confidence_note="Why.")), [])

    def test_every_field_is_required(self):
        for field in build.BIOGRAPHY_FIELDS:
            doc = self.doc()
            del doc[field]
            self.assertEqual(self.problems(doc), [f"biographies/de/kollaboration.yaml: missing field '{field}'"])

    def test_list_item_fields_are_required(self):
        for field, (required, _) in build.BIOGRAPHY_LISTS.items():
            for key in required:
                doc = self.doc()
                del doc[field][0][key]
                self.assertTrue(any(f"{key} is empty" in p for p in self.problems(doc)), (field, key))

    def test_political_life_values(self):
        for value in build.POLITICAL_LIFE:
            doc = self.doc(political_life=[{"value": value, "note": "A note.", "source": self.URL}])
            self.assertEqual(self.problems(doc), [])
        bad = self.doc(political_life=[{"value": "propaganda", "note": "A note.", "source": self.URL}])
        self.assertIn("bad value 'propaganda'", self.problems(bad)[0])

    def test_sources_must_be_listed(self):
        doc = self.doc(timeline=[{"date": "1940", "event": "An event.", "source": "https://example.org/b"}])
        self.assertIn("is not in the sources list", self.problems(doc)[0])

    def test_a_checked_source_needs_a_date(self):
        doc = self.doc(sources=[{"title": "A", "url": self.URL, "via": "checked"}])
        self.assertIn("checked date", self.problems(doc)[0])
        doc = self.doc(sources=[{"title": "A", "url": self.URL, "via": "memory"}])
        self.assertIn("bad via", self.problems(doc)[0])

    def test_bad_documents(self):
        self.assertIn("does not match the file name", self.problems(self.doc(id="fron"))[0])
        self.assertIn("does not match the folder", self.problems(self.doc(), "biographies/xx/kollaboration.yaml")[0])
        self.assertIn("bad confidence", self.problems(self.doc(confidence="sure"))[0])
        self.assertIn("bad status", self.problems(self.doc(today={"status": "x", "frequency": "a", "note": "b"}))[0])
        self.assertIn("checked must be", self.problems(self.doc(checked="soon"))[0])

    def test_length(self):
        self.assertIn("words (expected 150 to 250)", self.problems(self.doc(gloss="Short."))[0])
        self.assertIn("words (expected 150 to 250)", self.problems(self.doc(gloss="word " * 300))[0])

    def test_real_files(self):
        concepts, languages = build.load(build.ROOT)
        de = next(l for l in languages if l["code"] == "de")
        for bio_id in self.IDS:
            self.assertIn(bio_id, de["biographies"])
            self.assertTrue(150 <= build.biography_words(de["biographies"][bio_id]) <= 250, bio_id)

    def test_they_reach_data_json_in_spec_order(self):
        data = json.loads((build.ROOT / "site" / "data.json").read_text(encoding="utf-8"))
        found = list(data["languages"]["de"]["biographies"])
        self.assertEqual(found, [b for b in build.BIOGRAPHY_ORDER if b in found])
        self.assertEqual(found, self.IDS)
        self.assertEqual(data["languages"]["en"]["biographies"], {})

    def test_shared_words_agree_with_where_it_lives(self):
        concepts, languages = build.load(build.ROOT)
        de = next(l for l in languages if l["code"] == "de")
        statuses = {i["word"]: i["status"] for layer in de["where_it_lives"]["layers"] for i in layer["items"]}
        self.assertEqual(de["biographies"]["kamerad"]["today"]["status"], statuses["Kameradschaft"])
        self.assertEqual(de["biographies"]["genosse"]["today"]["status"], statuses["Genossenschaft"])
        for word, bio_id in (("Allmende", "allmende"), ("Gemeinwerk", "gemeinwerk"), ("Verein", "verein"),
                             ("Ehrenamt", "ehrenamt"), ("Solidarität", "solidaritaet")):
            self.assertEqual(de["biographies"][bio_id]["today"]["status"], statuses[word])

    def test_where_it_lives_links_to_biographies(self):
        concepts, languages = build.load(build.ROOT)
        de = next(l for l in languages if l["code"] == "de")
        linked = {i["biography"] for layer in de["where_it_lives"]["layers"] for i in layer["items"]
                  if "biography" in i}
        self.assertEqual(linked, set(self.IDS))

    def test_a_where_item_with_an_unknown_biography_is_reported(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            shutil.copytree(build.ROOT / "data", root / "data")
            path = root / "data" / "where-it-lives" / "de.yaml"
            text = path.read_text(encoding="utf-8")
            path.write_text(text.replace("biography: verein", "biography: nobody"), encoding="utf-8")
            with self.assertRaises(build.DataError) as ctx:
                build.load(root)
            self.assertIn("no biography 'nobody'", ctx.exception.problems[0])

    def test_the_page_exists_and_is_wired_up(self):
        page = (build.ROOT / "site" / "biography.html").read_text(encoding="utf-8")
        self.assertIn('data-page="biography"', page)
        self.assertIn('id="biography-title"', page)
        self.assertIn('id="site-footer"', page)
        self.assertIn("footer.c2-innovate.de", page)
        script = (build.ROOT / "site" / "app.js").read_text(encoding="utf-8")
        self.assertIn('"biography.html"', script)

    def test_they_are_not_scored(self):
        concepts, languages = build.load(build.ROOT)
        without = [{k: v for k, v in l.items() if k != "biographies"} for l in languages]

        def scores(langs):
            out = build.compute(concepts, langs)["languages"]
            return {code: {k: v for k, v in lang.items() if k != "biographies"} for code, lang in out.items()}

        self.assertEqual(scores(languages), scores(without))

    def test_a_link_to_an_unknown_biography_is_reported(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "data" / "languages").mkdir(parents=True)
            (root / "data" / "concepts.yaml").write_text(yaml.safe_dump({"concepts": CONCEPTS}))
            bad = lang("xx", "word", "word", "word")
            bad["entries"][0]["biography"] = "nobody"
            (root / "data" / "languages" / "xx.yaml").write_text(yaml.safe_dump(bad))
            with self.assertRaises(build.DataError) as ctx:
                build.load(root)
            self.assertIn("no biography 'nobody'", ctx.exception.problems[0])



class Reclaimable(unittest.TestCase):
    IDS = ["gemeinwerk", "allmende", "kollaboration", "notnachbar", "rocknstubn", "zusammenhelfen"]

    def item(self, **over):
        item = {"id": "gemeinwerk", "word": "Gemeinwerk", "gloss": "Shared work.", "status": "regional",
                "variety": "CH", "condition": "regional", "why": "Swiss only.", "reviving": "A foundation.",
                "practice": "A work day.", "confidence": "medium",
                "sources": [{"title": "A", "url": "https://example.org/a", "via": "checked",
                             "checked": "2026-11-05"}]}
        item.update(over)
        return item

    def doc(self, **over):
        doc = {"language": "de", "checked": "2026-11-05", "intro": "Words.", "items": [self.item()]}
        doc.update(over)
        return doc

    def problems(self, doc, name="reclaimable/de.yaml"):
        return build.validate_reclaimable(name, doc, {"de"})

    def german(self):
        concepts, languages = build.load(build.ROOT)
        return next(l for l in languages if l["code"] == "de")

    def test_valid(self):
        self.assertEqual(self.problems(self.doc()), [])
        self.assertEqual(self.problems(self.doc(items=[self.item(note="A note.", biography="gemeinwerk")])), [])

    def test_every_item_field_is_required(self):
        for field in build.RECLAIMABLE_ITEM_FIELDS + ("sources",):
            item = self.item()
            del item[field]
            self.assertTrue(self.problems(self.doc(items=[item])), field)

    def test_bad_items(self):
        for over in ({"status": "odd"}, {"condition": "lost"}, {"confidence": "sure"}, {"id": "Not An Id"},
                     {"extra": "x"}, {"note": ""}, {"sources": []}, {"sources": "https://example.org/a"},
                     {"sources": [{"title": "A", "url": "example.org", "via": "checked", "checked": "2026-11-05"}]},
                     {"sources": [{"title": "A", "url": "https://example.org/a", "via": "checked"}]}):
            self.assertTrue(self.problems(self.doc(items=[self.item(**over)])), over)

    def test_bad_documents(self):
        self.assertTrue(self.problems("text"))
        self.assertTrue(self.problems(self.doc(items=[])))
        self.assertTrue(self.problems(self.doc(items="x")))
        self.assertTrue(self.problems(self.doc(items=["x"])))
        self.assertTrue(self.problems(self.doc(language="en")))
        self.assertTrue(self.problems(self.doc(checked="soon")))
        self.assertTrue(self.problems(self.doc(extra="x")))
        self.assertTrue(self.problems(self.doc(items=[self.item(), self.item()])))

    def test_real_file_has_the_six_items_of_the_spec(self):
        items = self.german()["reclaimable"]["items"]
        self.assertEqual([i["id"] for i in items], self.IDS)
        for item in items:
            self.assertTrue(item["why"] and item["reviving"] and item["sources"], item["id"])

    def test_statuses_agree_with_where_it_lives(self):
        de = self.german()
        statuses = {i["word"]: i["status"] for layer in de["where_it_lives"]["layers"] for i in layer["items"]}
        items = {i["id"]: i for i in de["reclaimable"]["items"]}
        for item_id, word in (("gemeinwerk", "Gemeinwerk"), ("allmende", "Allmende"),
                              ("notnachbar", "Notnachbar"), ("rocknstubn", "Rocknstubn"),
                              ("zusammenhelfen", "zusammenhelfen")):
            self.assertEqual(items[item_id]["status"], statuses[word], word)

    def test_it_says_so_where_nobody_was_found_reviving_a_word(self):
        items = {i["id"]: i for i in self.german()["reclaimable"]["items"]}
        for item_id in ("notnachbar", "zusammenhelfen"):
            self.assertIn("found nobody reviving", items[item_id]["reviving"])

    def test_it_reaches_data_json(self):
        concepts, languages = build.load(build.ROOT)
        out = build.compute(concepts, languages)["languages"]
        self.assertEqual([i["id"] for i in out["de"]["reclaimable"]["items"]], self.IDS)
        self.assertIsNone(out["en"]["reclaimable"])
        written = json.loads((build.ROOT / "site" / "data.json").read_text(encoding="utf-8"))
        self.assertEqual(written["languages"]["de"]["reclaimable"], out["de"]["reclaimable"])

    def test_it_is_not_scored(self):
        concepts, languages = build.load(build.ROOT)
        without = [{k: v for k, v in l.items() if k != "reclaimable"} for l in languages]

        def scores(langs):
            out = build.compute(concepts, langs)["languages"]
            return {code: {k: v for k, v in lang.items() if k != "reclaimable"} for code, lang in out.items()}

        self.assertEqual(scores(languages), scores(without))

    def test_a_link_to_an_unknown_biography_is_reported(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "data" / "languages").mkdir(parents=True)
            (root / "data" / "reclaimable").mkdir()
            (root / "data" / "concepts.yaml").write_text(yaml.safe_dump({"concepts": CONCEPTS}))
            (root / "data" / "languages" / "de.yaml").write_text(yaml.safe_dump(lang("de", "word", "word", "word")))
            doc = self.doc(items=[self.item(biography="nobody")])
            (root / "data" / "reclaimable" / "de.yaml").write_text(yaml.safe_dump(doc))
            with self.assertRaises(build.DataError) as ctx:
                build.load(root)
            self.assertIn("no biography 'nobody'", ctx.exception.problems[0])

    def test_the_readme_has_the_section(self):
        self.assertIn("## From word to practice", (build.ROOT / "README.md").read_text(encoding="utf-8"))


class Hypothesis(unittest.TestCase):
    """The cooperation test on the numbers page: its results file follows its rule and the index."""

    HERE = build.ROOT / "build" / "hypothesis"
    DATA = build.ROOT / "site" / "index-data"

    @classmethod
    def setUpClass(cls):
        cls.rule = (cls.HERE / "RULE.md").read_text(encoding="utf-8")
        cls.result = json.loads((cls.DATA / "hypothesis.json").read_text(encoding="utf-8"))
        cls.core = [s.strip() for s in re.search(r"21 subfields: ([^.]+)\.", cls.rule).group(1).split(",")]

    def test_the_results_name_the_rule_they_ran_under(self):
        import hashlib
        self.assertEqual(self.result["run"]["rule_sha256"], hashlib.sha256((self.HERE / "RULE.md").read_bytes()).hexdigest())

    def test_core_counts_match_the_word_files(self):
        subs = json.loads((self.DATA / "subfields.json").read_text(encoding="utf-8"))
        rows = sum((json.loads((self.DATA / f"concept-list-{n}.json").read_text(encoding="utf-8")) for n in (0, 1)), [])
        sub_of = {r[0]: subs[r[4]]["id"] for r in rows}
        order = [s["id"] for s in self.result["subfields"]]
        self.assertEqual(order, self.core)
        for lang in self.result["languages"]:
            named = json.loads((self.DATA / "lang" / lang["code"] / "named.json").read_text(encoding="utf-8"))
            counts = [sum(1 for c in named if sub_of.get(c) == s) for s in order]
            self.assertEqual(lang["sub_named"], counts, lang["code"])
            self.assertEqual(lang["core"], sum(counts), lang["code"])
            self.assertEqual(lang["size"], len(named), lang["code"])

    def test_every_verdict_follows_the_rule(self):
        alpha = self.result["run"]["alpha"]
        for t in self.result["tests"]:
            culture = "predicted" if t["rho"] < 0 else "opposite" if t["rho"] > 0 else "none"
            grammar = "predicted" if t["share_won"] > 0.5 else "opposite" if t["share_won"] < 0.5 else "none"
            clear = t["p_culture"] < alpha and t["p_grammar"] < alpha
            want = ("Supported" if clear and culture == grammar == "predicted"
                    else "Contradicted" if clear and culture == grammar == "opposite" else "Not settled")
            self.assertEqual(t["verdict"], want, t["key"])

    def test_the_main_test_recomputes(self):
        import itertools
        import math
        tested = [l for l in self.result["languages"] if l["tested"]]
        x = [math.log(l["size"]) for l in tested]
        y = [math.log(l["core"]) for l in tested]
        mx, my = sum(x) / len(x), sum(y) / len(y)
        b = sum((a - mx) * (c - my) for a, c in zip(x, y)) / sum((a - mx) ** 2 for a in x)
        score = {l["code"]: math.exp(c - (my - b * mx) - b * a) for l, a, c in zip(tested, x, y)}
        for l in tested:
            self.assertAlmostEqual(l["score"], score[l["code"]], places=9)

        def ranks(v):
            order = sorted(range(len(v)), key=lambda i: v[i])
            r, i = [0.0] * len(v), 0
            while i < len(v):
                j = i
                while j + 1 < len(v) and v[order[j + 1]] == v[order[i]]:
                    j += 1
                for k in range(i, j + 1):
                    r[order[k]] = (i + j) / 2 + 1
                i = j + 1
            return r

        rx, ry = ranks([l["idv"] for l in tested]), ranks([score[l["code"]] for l in tested])
        m = (len(rx) + 1) / 2
        rho = sum((a - m) * (c - m) for a, c in zip(rx, ry)) / math.sqrt(sum((a - m) ** 2 for a in rx) * sum((c - m) ** 2 for c in ry))
        main = next(t for t in self.result["tests"] if t["key"] == "main")
        self.assertAlmostEqual(main["rho"], rho, places=9)

        drop = [score[l["code"]] for l in tested if l["pron"] == "drop"]
        req = [score[l["code"]] for l in tested if l["pron"] == "required"]
        won = lambda d, r: sum(1 if a > c else 0.5 if a == c else 0 for a in d for c in r)
        pairs, real = len(drop) * len(req), won(drop, req)
        allv = drop + req
        splits = [won([allv[i] for i in s], [allv[i] for i in range(len(allv)) if i not in s])
                  for s in itertools.combinations(range(len(allv)), len(drop))]
        p = sum(1 for u in splits if abs(u - pairs / 2) >= abs(real - pairs / 2) - 1e-9) / len(splits)
        self.assertEqual(main["pairs_won"], real)
        self.assertAlmostEqual(main["p_grammar"], p, places=9)
        self.assertEqual(main["splits"], len(splits))

    def test_the_words_file_holds_each_languages_core_words(self):
        words = json.loads((self.DATA / "hypothesis-words.json").read_text(encoding="utf-8"))
        core_ids = set(words["concepts"])
        self.assertEqual(len(core_ids), self.result["run"]["core_concepts"])
        order = [s["id"] for s in self.result["subfields"]]
        for lang in self.result["languages"]:
            named = json.loads((self.DATA / "lang" / lang["code"] / "named.json").read_text(encoding="utf-8"))
            mine = words["words"][lang["code"]]
            self.assertEqual(set(mine), {c for c in named if c in core_ids}, lang["code"])
            for cid, entry in mine.items():
                self.assertEqual(entry, named[cid], (lang["code"], cid))
            per_sub = [sum(1 for c in mine if words["concepts"][c][0] == i) for i in range(len(order))]
            self.assertEqual(per_sub, lang["sub_named"], lang["code"])

    def test_the_chance_chart_holds_every_shuffle(self):
        culture = self.result["null"]["culture"]
        self.assertEqual(sum(b["n"] for b in culture), self.result["run"]["shuffles"])
        grammar = self.result["null"]["grammar"]
        main = next(t for t in self.result["tests"] if t["key"] == "main")
        self.assertEqual(sum(b["n"] for b in grammar), main["splits"])


if __name__ == "__main__":
    unittest.main()
