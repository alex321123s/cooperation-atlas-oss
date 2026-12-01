#!/usr/bin/env python3
"""Validate the Cooperation Atlas YAML data and write site/data.json.

Usage: python3 build/build.py [--check]
  --check validates only and writes nothing.
Exit code 1 and one line per problem if the data is invalid.
"""
import datetime
import json
import re
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent
CORNERS = ["community", "relationships", "feelings", "respect", "nature-time", "knowledge"]
GROUPS = {"major", "collaborative"}
POINTS = {"word": 1.0, "phrase": 0.5, "none": 0.0}
CONFIDENCE = ["high", "medium", "low"]
UNVERIFIED = "unverified"
CONCEPT_FIELDS = ("id", "corner", "meaning")
HEADER_FIELDS = ("language", "code", "group", "entries")
ENTRY_FIELDS = ("concept", "form", "text", "literal", "example", "audio", "source", "confidence")
OPTIONAL_ENTRY_FIELDS = ("practice", "naming", "status", "variety", "dictionary", "alternatives",
                         "biography", "match", "note", "gap_note")
OPTIONAL_CONCEPT_FIELDS = ("source_lang", "kind", "short")
ALTERNATIVE_FIELDS = ("text", "naming", "status", "variety", "note", "source")
NAMINGS = ["word", "compound", "phrase", "regional", "legal", "loan", "none"]
STATUSES = ["everyday", "learned", "specialist", "regional", "legal", "historical", "loaded",
            "borrowed", "new", "unreviewed"]
MATCHES = ["partial", "generic"]
KINDS = ["rivalry"]
DEFAULT_STATUS = "unreviewed"
# Scoring in a reviewed language (see score_entry). Everything not in FULL_STATUSES earns half.
FULL_STATUSES = {"everyday", "legal"}
# Extra keys of a corner's status breakdown, for entries that earn nothing.
GENERIC, NEEDS_CHECKING, NOT_FOUND = "generic", "needs-checking", "none"
BREAKDOWN_ORDER = STATUSES + [GENERIC, NEEDS_CHECKING, NOT_FOUND]
BIOGRAPHY_ID = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")
# data/where-it-lives/<code>.yaml: shown on a profile, never scored.
WHERE_FIELDS = ("language", "checked", "intro", "layers")
WHERE_LAYER_FIELDS = ("id", "title", "summary", "items")
WHERE_ITEM_FIELDS = ("word", "gloss", "status", "variety", "source")
OPTIONAL_WHERE_ITEM_FIELDS = ("figure", "note", "biography")
# data/biographies/<code>/<id>.yaml: word biographies, shown on their own page, never scored.
BIOGRAPHY_ORDER = ["kollaboration", "gemeinschaft", "genosse", "kamerad", "fron", "allmende",
                   "gemeinwerk", "verein", "ehrenamt", "solidaritaet"]
BIOGRAPHY_FIELDS = ("id", "language", "checked", "headword", "gloss", "senses", "timeline",
                    "political_life", "today", "related", "sources", "confidence")
OPTIONAL_BIOGRAPHY_FIELDS = ("confidence_note",)
POLITICAL_LIFE = ["branding", "civic campaign", "legal codification", "coercion", "regime use",
                  "reclaiming"]
# Per list: required fields, optional fields. Each item names its evidence in `source`.
BIOGRAPHY_LISTS = {
    "senses": (("word", "text", "label", "dictionary", "source"), ("date",)),
    "timeline": (("date", "event", "source"), ()),
    "political_life": (("value", "note", "source"), ()),
    "related": (("word", "note", "source"), ()),
}
BIOGRAPHY_TODAY_FIELDS = ("status", "frequency", "note")
BIOGRAPHY_SOURCE_FIELDS = ("title", "url", "via")
OPTIONAL_BIOGRAPHY_SOURCE_FIELDS = ("checked",)
# `via` says where a source comes from: a research digest, or checked in the run that wrote it.
BIOGRAPHY_VIA = ["research/german/01", "research/german/02", "checked"]
BIOGRAPHY_WORDS = (150, 250)
# data/reclaimable/<code>.yaml: words a practice could come back through, shown on a profile, never
# scored. Sources have the same form as a biography's.
RECLAIMABLE_FIELDS = ("language", "checked", "intro", "items")
RECLAIMABLE_ITEM_FIELDS = ("id", "word", "gloss", "status", "variety", "condition", "why", "reviving",
                           "practice", "confidence")
OPTIONAL_RECLAIMABLE_ITEM_FIELDS = ("note", "biography")
CONDITIONS = ["dormant", "regional", "tainted"]
# What the Gives section adds from where-it-lives: (id, title, layer id, status or None for all).
# The coinages share a layer with loans, so only that layer filters by status.
GIVES_LAYERS = [
    ("institution", "Institution words", "legal-institutional", None),
    ("regional", "Regional words", "regional", None),
    ("coinages", "New coinages", "borrowed-coined", "new"),
]


class DataError(Exception):
    """Carries every validation problem, so one run reports them all."""

    def __init__(self, problems):
        super().__init__("\n".join(problems))
        self.problems = problems


def validate_concepts(doc):
    problems, seen = [], set()
    concepts = doc.get("concepts") if isinstance(doc, dict) else None
    if not isinstance(concepts, list) or not concepts:
        return ["concepts.yaml: expected a non-empty 'concepts' list"]
    for i, c in enumerate(concepts):
        where = f"concepts.yaml: concept #{i + 1}"
        missing = [f for f in CONCEPT_FIELDS if not (isinstance(c, dict) and c.get(f))]
        if missing:
            problems.append(f"{where}: missing field(s) {', '.join(missing)}")
            continue
        where = f"concepts.yaml: {c['id']}"
        if c["id"] in seen:
            problems.append(f"{where}: duplicate id")
        seen.add(c["id"])
        if c["corner"] not in CORNERS:
            problems.append(f"{where}: unknown corner '{c['corner']}' (expected one of {', '.join(CORNERS)})")
        unknown = set(c) - set(CONCEPT_FIELDS) - set(OPTIONAL_CONCEPT_FIELDS)
        if unknown:
            problems.append(f"{where}: unknown field(s) {', '.join(sorted(unknown))}")
        if "kind" in c and c["kind"] not in KINDS:
            problems.append(f"{where}: bad kind '{c['kind']}' (expected {', '.join(KINDS)})")
        if "source_lang" in c and not (isinstance(c["source_lang"], str) and c["source_lang"]):
            problems.append(f"{where}: source_lang must be a language code")
        if "short" in c and not (isinstance(c["short"], str) and c["short"].strip()):
            problems.append(f"{where}: short must be non-empty text")
    return problems


def validate_source_langs(concepts, codes):
    """source_lang can only be checked once the language files are known."""
    return [
        f"concepts.yaml: {c['id']}: source_lang '{c['source_lang']}' is not a language in data/languages"
        for c in concepts
        if "source_lang" in c and c["source_lang"] not in codes
    ]


def is_text(value):
    return isinstance(value, str) and bool(value.strip())


def validate_review(name, doc):
    """The language-level review mark: reviewed: true plus reviewed_on: 'YYYY-MM-DD'."""
    problems = []
    reviewed = doc.get("reviewed", False)
    if not isinstance(reviewed, bool):
        problems.append(f"{name}: reviewed must be true or false")
    if reviewed is True and "reviewed_on" not in doc:
        problems.append(f"{name}: a reviewed language needs reviewed_on")
    if "reviewed_on" in doc:
        if reviewed is not True:
            problems.append(f"{name}: reviewed_on is set but reviewed is not true")
        try:
            datetime.date.fromisoformat(doc["reviewed_on"])
        except (TypeError, ValueError):
            problems.append(f"{name}: reviewed_on must be a quoted date like '2026-11-05'")
    return problems


def validate_tags(where, item):
    """naming, status and variety, shared by entries and alternatives."""
    problems = []
    if "naming" in item and item["naming"] not in NAMINGS:
        problems.append(f"{where}: bad naming '{item['naming']}' (expected one of {', '.join(NAMINGS)})")
    if "status" in item and item["status"] not in STATUSES:
        problems.append(f"{where}: bad status '{item['status']}' (expected one of {', '.join(STATUSES)})")
    if "variety" in item and not is_text(item["variety"]):
        problems.append(f"{where}: variety must be DE, AT, CH, BY or a region name")
    return problems


def validate_alternatives(where, alternatives):
    if not isinstance(alternatives, list):
        return [f"{where}: alternatives must be a list"]
    problems = []
    for i, alt in enumerate(alternatives):
        at = f"{where}: alternative #{i + 1}"
        if not isinstance(alt, dict):
            problems.append(f"{at} is not a mapping")
            continue
        unknown = set(alt) - set(ALTERNATIVE_FIELDS)
        if unknown:
            problems.append(f"{at}: unknown field(s) {', '.join(sorted(unknown))}")
        if not is_text(alt.get("text")):
            problems.append(f"{at}: text is empty")
        if not is_text(alt.get("source")):
            problems.append(f"{at}: source is empty (use \"{UNVERIFIED}\" if nothing was checked)")
        problems += validate_tags(at, alt)
        if "note" in alt and not is_text(alt["note"]):
            problems.append(f"{at}: note must be non-empty text")
    return problems


def validate_entry_tags(where, e):
    """The optional review fields of one entry, and how they fit its form."""
    problems = validate_tags(where, e)
    naming = e.get("naming")
    if naming in ("word", "compound") and e["form"] != "word":
        problems.append(f"{where}: naming {naming} needs form word")
    if naming == "phrase" and e["form"] != "phrase":
        problems.append(f"{where}: naming phrase needs form phrase")
    if "naming" in e and (naming == "none") != (e["form"] == "none"):
        problems.append(f"{where}: naming none and form none go together")
    if "match" in e:
        if e["match"] not in MATCHES:
            problems.append(f"{where}: bad match '{e['match']}' (expected one of {', '.join(MATCHES)})")
        if e["form"] == "none":
            problems.append(f"{where}: match needs an entry with text")
    if "dictionary" in e and not is_text(e["dictionary"]):
        problems.append(f"{where}: dictionary must name a source and its edition or check date")
    for field in ("note", "gap_note"):
        if field in e and not is_text(e[field]):
            problems.append(f"{where}: {field} must be non-empty text")
    if "biography" in e and not (isinstance(e["biography"], str) and BIOGRAPHY_ID.match(e["biography"])):
        problems.append(f"{where}: biography must be a lower-case id like 'kollaboration'")
    if "alternatives" in e:
        problems += validate_alternatives(where, e["alternatives"])
    return problems


def validate_language(name, doc, concept_ids):
    if not isinstance(doc, dict):
        return [f"{name}: expected a mapping with {', '.join(HEADER_FIELDS)}"]
    problems = [f"{name}: missing header field '{f}'" for f in HEADER_FIELDS if not doc.get(f)]
    if problems:
        return problems
    if doc["code"] != Path(name).stem:
        problems.append(f"{name}: code '{doc['code']}' does not match the file name")
    if doc["group"] not in GROUPS:
        problems.append(f"{name}: bad group '{doc['group']}' (expected major or collaborative)")
    if "notes" in doc and not (isinstance(doc["notes"], str) and doc["notes"].strip()):
        problems.append(f"{name}: notes must be non-empty text (leave the field out if there are none)")
    problems += validate_review(name, doc)

    seen = set()
    for i, e in enumerate(doc["entries"]):
        if not isinstance(e, dict):
            problems.append(f"{name}: entry #{i + 1} is not a mapping")
            continue
        where = f"{name}: {e.get('concept') or f'entry #{i + 1}'}"
        missing = [f for f in ENTRY_FIELDS if f not in e or e[f] is None]
        if missing:
            problems.append(f"{where}: missing field(s) {', '.join(missing)}")
            continue
        unknown = set(e) - set(ENTRY_FIELDS) - set(OPTIONAL_ENTRY_FIELDS)
        if unknown:
            problems.append(f"{where}: unknown field(s) {', '.join(sorted(unknown))}")
        if e["concept"] not in concept_ids:
            problems.append(f"{where}: unknown concept id")
        if e["concept"] in seen:
            problems.append(f"{where}: duplicate entry")
        seen.add(e["concept"])
        if e["form"] not in POINTS:
            problems.append(f"{where}: bad form '{e['form']}' (expected word, phrase or none)")
        elif e["form"] == "none" and e["text"]:
            problems.append(f"{where}: form is none but text is set")
        elif e["form"] != "none" and not e["text"]:
            problems.append(f"{where}: form is {e['form']} but text is empty")
        if e["confidence"] not in CONFIDENCE:
            problems.append(f"{where}: bad confidence '{e['confidence']}' (expected high, medium or low)")
        if not e["source"]:
            problems.append(f"{where}: source is empty (use \"{UNVERIFIED}\" if nothing was checked)")
        if e["source"] == UNVERIFIED and e["confidence"] != "low":
            problems.append(f"{where}: an unverified entry must have confidence low")
        problems += validate_entry_tags(where, e)
    for missing_id in [c for c in concept_ids if c not in seen]:
        problems.append(f"{name}: no entry for concept '{missing_id}'")
    return problems


def validate_where_item(where, item):
    if not isinstance(item, dict):
        return [f"{where} is not a mapping"]
    problems = [f"{where}: {f} is empty" for f in WHERE_ITEM_FIELDS if not is_text(item.get(f))]
    unknown = set(item) - set(WHERE_ITEM_FIELDS) - set(OPTIONAL_WHERE_ITEM_FIELDS)
    if unknown:
        problems.append(f"{where}: unknown field(s) {', '.join(sorted(unknown))}")
    if is_text(item.get("status")) and item["status"] not in STATUSES:
        problems.append(f"{where}: bad status '{item['status']}' (expected one of {', '.join(STATUSES)})")
    source = item.get("source")
    if is_text(source) and source != UNVERIFIED and "http" not in source:
        problems.append(f"{where}: source needs a URL (use \"{UNVERIFIED}\" if nothing was checked)")
    for field in OPTIONAL_WHERE_ITEM_FIELDS:
        if field in item and not is_text(item[field]):
            problems.append(f"{where}: {field} must be non-empty text")
    return problems


def validate_where(name, doc, codes):
    """One where-it-lives file: layers of items, each with word, gloss, status, variety, source."""
    if not isinstance(doc, dict):
        return [f"{name}: expected a mapping with {', '.join(WHERE_FIELDS)}"]
    problems = [f"{name}: missing field '{f}'" for f in WHERE_FIELDS if not doc.get(f)]
    if problems:
        return problems
    unknown = set(doc) - set(WHERE_FIELDS)
    if unknown:
        problems.append(f"{name}: unknown field(s) {', '.join(sorted(unknown))}")
    if doc["language"] != Path(name).stem:
        problems.append(f"{name}: language '{doc['language']}' does not match the file name")
    if doc["language"] not in codes:
        problems.append(f"{name}: language '{doc['language']}' is not in data/languages")
    try:
        datetime.date.fromisoformat(doc["checked"])
    except (TypeError, ValueError):
        problems.append(f"{name}: checked must be a quoted date like '2026-11-05'")
    if not isinstance(doc["layers"], list):
        return problems + [f"{name}: layers must be a list"]
    layer_ids, words = set(), set()
    for i, layer in enumerate(doc["layers"]):
        at = f"{name}: layer #{i + 1}"
        if not isinstance(layer, dict):
            problems.append(f"{at} is not a mapping")
            continue
        empty = [f for f in WHERE_LAYER_FIELDS if not layer.get(f)]
        if empty:
            problems.append(f"{at}: missing field(s) {', '.join(empty)}")
            continue
        at = f"{name}: {layer['id']}"
        if layer["id"] in layer_ids:
            problems.append(f"{at}: duplicate layer id")
        layer_ids.add(layer["id"])
        unknown = set(layer) - set(WHERE_LAYER_FIELDS)
        if unknown:
            problems.append(f"{at}: unknown field(s) {', '.join(sorted(unknown))}")
        if not isinstance(layer["items"], list):
            problems.append(f"{at}: items must be a list")
            continue
        for j, item in enumerate(layer["items"]):
            problems += validate_where_item(f"{at}: item #{j + 1}", item)
            word = item.get("word") if isinstance(item, dict) else None
            if isinstance(word, str):
                if word in words:
                    problems.append(f"{at}: duplicate word '{word}'")
                words.add(word)
    return problems


def is_date(value):
    try:
        datetime.date.fromisoformat(value)
    except (TypeError, ValueError):
        return False
    return True


def biography_words(doc):
    """The length of a biography: its prose, leaving out labels, names and the source list."""
    parts = [doc["gloss"], doc["today"]["frequency"], doc["today"]["note"]]
    parts += [item["text"] for item in doc["senses"]]
    parts += [item["event"] for item in doc["timeline"]]
    parts += [item["note"] for item in doc["political_life"] + doc["related"]]
    return len(" ".join(parts).split())


def validate_biography_sources(where, sources):
    if not isinstance(sources, list):
        return [f"{where}: sources must be a list"]
    problems = []
    for i, source in enumerate(sources):
        at = f"{where}: source #{i + 1}"
        if not isinstance(source, dict):
            problems.append(f"{at} is not a mapping")
            continue
        problems += [f"{at}: {f} is empty" for f in BIOGRAPHY_SOURCE_FIELDS if not is_text(source.get(f))]
        unknown = set(source) - set(BIOGRAPHY_SOURCE_FIELDS) - set(OPTIONAL_BIOGRAPHY_SOURCE_FIELDS)
        if unknown:
            problems.append(f"{at}: unknown field(s) {', '.join(sorted(unknown))}")
        if is_text(source.get("url")) and not source["url"].startswith("http"):
            problems.append(f"{at}: url must start with http")
        if is_text(source.get("via")) and source["via"] not in BIOGRAPHY_VIA:
            problems.append(f"{at}: bad via '{source['via']}' (expected one of {', '.join(BIOGRAPHY_VIA)})")
        if source.get("via") == "checked" and not is_date(source.get("checked")):
            problems.append(f"{at}: a checked source needs a quoted checked date")
    return problems


def validate_biography_list(where, field, items, urls):
    """One of the lists in BIOGRAPHY_LISTS. Every source must be listed, or be 'unverified'."""
    if not isinstance(items, list):
        return [f"{where}: {field} must be a list"]
    required, optional = BIOGRAPHY_LISTS[field]
    problems = []
    for i, item in enumerate(items):
        at = f"{where}: {field} #{i + 1}"
        if not isinstance(item, dict):
            problems.append(f"{at} is not a mapping")
            continue
        problems += [f"{at}: {f} is empty" for f in required if not is_text(item.get(f))]
        unknown = set(item) - set(required) - set(optional)
        if unknown:
            problems.append(f"{at}: unknown field(s) {', '.join(sorted(unknown))}")
        problems += [f"{at}: {f} must be non-empty text" for f in optional
                     if f in item and not is_text(item[f])]
        source = item.get("source")
        if is_text(source) and source != UNVERIFIED and source not in urls:
            problems.append(f"{at}: source '{source}' is not in the sources list")
    return problems


def validate_biography(name, doc, codes):
    """One biography file. name is 'biographies/<code>/<id>.yaml'."""
    if not isinstance(doc, dict):
        return [f"{name}: expected a mapping with {', '.join(BIOGRAPHY_FIELDS)}"]
    problems = [f"{name}: missing field '{f}'" for f in BIOGRAPHY_FIELDS if not doc.get(f)]
    if problems:
        return problems
    unknown = set(doc) - set(BIOGRAPHY_FIELDS) - set(OPTIONAL_BIOGRAPHY_FIELDS)
    if unknown:
        problems.append(f"{name}: unknown field(s) {', '.join(sorted(unknown))}")
    path = Path(name)
    if doc["id"] != path.stem:
        problems.append(f"{name}: id '{doc['id']}' does not match the file name")
    if not (isinstance(doc["id"], str) and BIOGRAPHY_ID.match(doc["id"])):
        problems.append(f"{name}: id must be lower-case like 'kollaboration'")
    if doc["language"] != path.parent.name:
        problems.append(f"{name}: language '{doc['language']}' does not match the folder")
    if doc["language"] not in codes:
        problems.append(f"{name}: language '{doc['language']}' is not in data/languages")
    if not is_date(doc["checked"]):
        problems.append(f"{name}: checked must be a quoted date like '2026-11-05'")
    for field in ("headword", "gloss"):
        if not is_text(doc[field]):
            problems.append(f"{name}: {field} must be non-empty text")
    if doc["confidence"] not in CONFIDENCE:
        problems.append(f"{name}: bad confidence '{doc['confidence']}' (expected high, medium or low)")
    if "confidence_note" in doc and not is_text(doc["confidence_note"]):
        problems.append(f"{name}: confidence_note must be non-empty text")

    today = doc["today"]
    if isinstance(today, dict):
        problems += [f"{name}: today: {f} is empty" for f in BIOGRAPHY_TODAY_FIELDS if not is_text(today.get(f))]
        unknown = set(today) - set(BIOGRAPHY_TODAY_FIELDS)
        if unknown:
            problems.append(f"{name}: today: unknown field(s) {', '.join(sorted(unknown))}")
        if is_text(today.get("status")) and today["status"] not in STATUSES:
            problems.append(f"{name}: today: bad status '{today['status']}' (expected one of {', '.join(STATUSES)})")
    else:
        problems.append(f"{name}: today must be a mapping with {', '.join(BIOGRAPHY_TODAY_FIELDS)}")

    source_problems = validate_biography_sources(name, doc["sources"])
    problems += source_problems
    urls = {s.get("url") for s in doc["sources"] if isinstance(s, dict)} if isinstance(doc["sources"], list) else set()
    for field in BIOGRAPHY_LISTS:
        problems += validate_biography_list(name, field, doc[field], urls)
    if isinstance(doc["political_life"], list):
        for i, item in enumerate(doc["political_life"]):
            value = item.get("value") if isinstance(item, dict) else None
            if is_text(value) and value not in POLITICAL_LIFE:
                problems.append(f"{name}: political_life #{i + 1}: bad value '{value}' "
                                f"(expected one of {', '.join(POLITICAL_LIFE)})")
    if not problems:
        low, high = BIOGRAPHY_WORDS
        words = biography_words(doc)
        if not low <= words <= high:
            problems.append(f"{name}: {words} words (expected {low} to {high})")
    return problems


def validate_reclaimable_item(where, item):
    if not isinstance(item, dict):
        return [f"{where} is not a mapping"]
    problems = [f"{where}: {f} is empty" for f in RECLAIMABLE_ITEM_FIELDS if not is_text(item.get(f))]
    unknown = set(item) - set(RECLAIMABLE_ITEM_FIELDS) - set(OPTIONAL_RECLAIMABLE_ITEM_FIELDS) - {"sources"}
    if unknown:
        problems.append(f"{where}: unknown field(s) {', '.join(sorted(unknown))}")
    if is_text(item.get("id")) and not BIOGRAPHY_ID.match(item["id"]):
        problems.append(f"{where}: id must be lower-case like 'gemeinwerk'")
    if is_text(item.get("status")) and item["status"] not in STATUSES:
        problems.append(f"{where}: bad status '{item['status']}' (expected one of {', '.join(STATUSES)})")
    if is_text(item.get("condition")) and item["condition"] not in CONDITIONS:
        problems.append(f"{where}: bad condition '{item['condition']}' (expected one of {', '.join(CONDITIONS)})")
    if is_text(item.get("confidence")) and item["confidence"] not in CONFIDENCE:
        problems.append(f"{where}: bad confidence '{item['confidence']}' (expected high, medium or low)")
    for field in OPTIONAL_RECLAIMABLE_ITEM_FIELDS:
        if field in item and not is_text(item[field]):
            problems.append(f"{where}: {field} must be non-empty text")
    if not item.get("sources"):
        problems.append(f"{where}: sources is empty")
    else:
        problems += validate_biography_sources(where, item["sources"])
    return problems


def validate_reclaimable(name, doc, codes):
    """One reclaimable file: why each word is dormant, regional or tainted, who revives it, sources."""
    if not isinstance(doc, dict):
        return [f"{name}: expected a mapping with {', '.join(RECLAIMABLE_FIELDS)}"]
    problems = [f"{name}: missing field '{f}'" for f in RECLAIMABLE_FIELDS if not doc.get(f)]
    if problems:
        return problems
    unknown = set(doc) - set(RECLAIMABLE_FIELDS)
    if unknown:
        problems.append(f"{name}: unknown field(s) {', '.join(sorted(unknown))}")
    if doc["language"] != Path(name).stem:
        problems.append(f"{name}: language '{doc['language']}' does not match the file name")
    if doc["language"] not in codes:
        problems.append(f"{name}: language '{doc['language']}' is not in data/languages")
    if not is_date(doc["checked"]):
        problems.append(f"{name}: checked must be a quoted date like '2026-11-05'")
    if not is_text(doc["intro"]):
        problems.append(f"{name}: intro must be non-empty text")
    if not isinstance(doc["items"], list):
        return problems + [f"{name}: items must be a list"]
    seen = set()
    for i, item in enumerate(doc["items"]):
        at = f"{name}: item #{i + 1}"
        problems += validate_reclaimable_item(at, item)
        item_id = item.get("id") if isinstance(item, dict) else None
        if is_text(item_id):
            if item_id in seen:
                problems.append(f"{at}: duplicate id '{item_id}'")
            seen.add(item_id)
    return problems


def biography_rank(bio_id):
    """Spec order first, anything else after it by name."""
    return (BIOGRAPHY_ORDER.index(bio_id) if bio_id in BIOGRAPHY_ORDER else len(BIOGRAPHY_ORDER), bio_id)


def score_entry(entry, reviewed):
    """Returns (points, breakdown key) for one entry. The rule is the same for every language.

    Not reviewed: the old points by form, and the entry's status as it stands.
    Reviewed: 1 for an everyday or legal word or compound; 0.5 for a phrase, a regional naming, a
    partial match or any other status; 0 for none, a generic match, or an entry nobody checked.
    """
    status = entry.get("status", DEFAULT_STATUS)
    if not reviewed:
        points = POINTS[entry["form"]]
        return points, (status if points else NOT_FOUND)
    unchecked = entry["source"] == UNVERIFIED
    if entry["form"] == "none":
        return 0.0, (NEEDS_CHECKING if unchecked else NOT_FOUND)
    if unchecked or status == DEFAULT_STATUS:
        return 0.0, NEEDS_CHECKING
    if entry.get("match") == "generic":
        return 0.0, GENERIC
    half = (
        entry["form"] == "phrase"
        or entry.get("naming") == "regional"
        or entry.get("match") == "partial"
        or status not in FULL_STATUSES
    )
    return (0.5 if half else 1.0), status


def score_corner(ids, scored):
    """ids: the concepts this corner counts. scored: concept id -> (points, breakdown key)."""
    points = sum(scored[cid][0] for cid in ids)
    possible = len(ids)
    named = sum(1 for cid in ids if scored[cid][0] > 0)
    keys = [scored[cid][1] for cid in ids]
    return {
        "points": points,
        "possible": possible,
        "score": round(points / possible * 100, 1) if possible else None,
        "named": named,
        "summary": f"{named} of {possible} concepts",
        "statuses": {key: keys.count(key) for key in BREAKDOWN_ORDER if key in keys},
        "counted": list(ids),
    }


def holds_word(entry, points, reviewed):
    """A language holds a concept in a word if it has one that names it. In a reviewed language a
    word that earned nothing (a generic match, an unchecked entry) doesn't name it."""
    return entry["form"] == "word" and (points > 0 or not reviewed)


def gives_words(where):
    """The where-it-lives items the Gives section adds, one group per GIVES_LAYERS row."""
    if not where:
        return []
    layers = {layer["id"]: layer for layer in where["layers"]}
    groups = []
    for group_id, title, layer_id, status in GIVES_LAYERS:
        items = layers.get(layer_id, {}).get("items", [])
        items = [item for item in items if status is None or item["status"] == status]
        if items:
            groups.append({"id": group_id, "title": title, "items": items})
    return groups


def with_gives(where):
    """The where-it-lives document as the site gets it. The groups stay inside it, so that nothing
    outside where_it_lives depends on that file and it can't reach a score."""
    return {**where, "gives": gives_words(where)} if where else None


def compute(concepts, languages):
    """languages: validated language documents. Returns the data.json structure."""
    scores = {
        l["code"]: {e["concept"]: score_entry(e, l.get("reviewed", False)) for e in l["entries"]}
        for l in languages
    }
    holds = {
        l["code"]: {
            e["concept"]: holds_word(e, scores[l["code"]][e["concept"]][0], l.get("reviewed", False))
            for e in l["entries"]
        }
        for l in languages
    }
    rivalry = [c["id"] for c in concepts if c.get("kind") == "rivalry"]
    scorable = [c for c in concepts if c["id"] not in rivalry]
    out = {}
    for lang in languages:
        code = lang["code"]
        reviewed = lang.get("reviewed", False)
        scored = scores[code]
        gap_notes = {e["concept"] for e in lang["entries"] if "gap_note" in e}
        home = [c["id"] for c in scorable if c.get("source_lang") == code]
        corners = {}
        for corner in CORNERS:
            ids = [c["id"] for c in scorable if c["corner"] == corner]
            corners[corner] = score_corner([cid for cid in ids if cid not in home], scored)
            corners[corner]["home"] = [cid for cid in ids if cid in home]
        gaps, gives = [], []
        for cid in (c["id"] for c in scorable):
            others_with_word = sum(1 for other in holds if other != code and holds[other][cid])
            # A gap_note says the word it has isn't the plain word: a gap, whatever others have.
            if cid in gap_notes or (not holds[code][cid] and others_with_word >= 1):
                gaps.append(cid)
            elif holds[code][cid] and others_with_word <= 1:
                gives.append(cid)

        def role(cid):
            return "rivalry" if cid in rivalry else "home" if cid in home else "counted"

        out[code] = {
            "language": lang["language"],
            "code": code,
            "group": lang["group"],
            "reviewed": reviewed,
            "reviewed_on": lang.get("reviewed_on", ""),
            "notes": lang.get("notes", ""),
            "where_it_lives": with_gives(lang.get("where_it_lives")),
            "biographies": lang.get("biographies", {}),
            "reclaimable": lang.get("reclaimable"),
            "corners": corners,
            "home": home,
            "rivalry": rivalry,
            "gaps": gaps,
            "gives": gives,
            "confidence": {
                level: sum(1 for e in lang["entries"] if e["confidence"] == level)
                for level in CONFIDENCE
            },
            "entries": [
                {
                    **e,
                    "status": e.get("status", DEFAULT_STATUS),
                    "points": scored[e["concept"]][0],
                    "breakdown": scored[e["concept"]][1],
                    "holds_word": holds[code][e["concept"]],
                    "scoring": role(e["concept"]),
                }
                for e in lang["entries"]
            ],
        }
    return {"corners": CORNERS, "concepts": concepts, "languages": out}


def load(root):
    """Read and validate everything under root/data. Raises DataError."""
    concepts_doc = yaml.safe_load((root / "data" / "concepts.yaml").read_text(encoding="utf-8"))
    problems = validate_concepts(concepts_doc)
    if problems:
        raise DataError(problems)
    concepts = concepts_doc["concepts"]
    ids = [c["id"] for c in concepts]
    languages = []
    for path in sorted((root / "data" / "languages").glob("*.yaml")):
        doc = yaml.safe_load(path.read_text(encoding="utf-8"))
        problems += validate_language(path.name, doc, ids)
        languages.append(doc)
    if not languages:
        problems.append("data/languages: no language files found")
    codes = {l["code"] for l in languages if isinstance(l, dict) and l.get("code")}
    problems += validate_source_langs(concepts, codes)
    # Rides along on the language document for compute() to copy; no scoring code reads it.
    by_code = {l["code"]: l for l in languages if isinstance(l, dict) and l.get("code")}
    for path in sorted((root / "data" / "where-it-lives").glob("*.yaml")):
        doc = yaml.safe_load(path.read_text(encoding="utf-8"))
        found = validate_where(f"where-it-lives/{path.name}", doc, codes)
        problems += found
        if not found:
            by_code[doc["language"]]["where_it_lives"] = doc
    # The same for biographies: keyed by id, in spec order, and read by no scoring code.
    paths = sorted((root / "data" / "biographies").glob("*/*.yaml"), key=lambda p: biography_rank(p.stem))
    for path in paths:
        doc = yaml.safe_load(path.read_text(encoding="utf-8"))
        found = validate_biography(f"biographies/{path.parent.name}/{path.name}", doc, codes)
        problems += found
        if not found:
            by_code[doc["language"]].setdefault("biographies", {})[doc["id"]] = doc
    # And for reclaimable words.
    for path in sorted((root / "data" / "reclaimable").glob("*.yaml")):
        doc = yaml.safe_load(path.read_text(encoding="utf-8"))
        found = validate_reclaimable(f"reclaimable/{path.name}", doc, codes)
        problems += found
        if not found:
            by_code[doc["language"]]["reclaimable"] = doc
    known = {p.stem for p in paths} | set(BIOGRAPHY_ORDER)
    for lang in by_code.values():
        for e in lang.get("entries") or []:
            if isinstance(e, dict) and "biography" in e and e["biography"] not in known:
                problems.append(f"{lang['code']}.yaml: {e.get('concept')}: no biography '{e['biography']}'")
    for lang in languages:
        layers = (lang.get("where_it_lives") or {}).get("layers") or []
        for item in (i for layer in layers if isinstance(layer, dict) for i in layer.get("items") or []):
            if isinstance(item, dict) and "biography" in item and item["biography"] not in known:
                problems.append(f"where-it-lives/{lang['code']}.yaml: {item.get('word')}: "
                                f"no biography '{item['biography']}'")
        for item in (lang.get("reclaimable") or {}).get("items") or []:
            if "biography" in item and item["biography"] not in known:
                problems.append(f"reclaimable/{lang['code']}.yaml: {item['id']}: "
                                f"no biography '{item['biography']}'")
    if problems:
        raise DataError(problems)
    return concepts, languages


def main(argv):
    try:
        concepts, languages = load(ROOT)
    except DataError as err:
        print(f"{len(err.problems)} problem(s) in the data:", file=sys.stderr)
        for problem in err.problems:
            print(f"  - {problem}", file=sys.stderr)
        return 1
    except yaml.YAMLError as err:
        print(f"YAML syntax error: {err}", file=sys.stderr)
        return 1
    if "--check" in argv:
        print(f"OK: {len(concepts)} concepts, {len(languages)} languages")
        return 0
    data = compute(concepts, languages)
    target = ROOT / "site" / "data.json"
    target.parent.mkdir(exist_ok=True)
    target.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {target.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
