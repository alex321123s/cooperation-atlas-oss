#!/usr/bin/env python3
"""The cooperation test on the numbers page. The rule is RULE.md beside this file, written before
the test first ran (6 Nov 2026); this script applies it and writes site/index-data/hypothesis.json.

Run:  python3 build/hypothesis/hypothesis.py     (needs numpy; the shuffles are seeded, so a rerun
on the same index gives the same numbers). build/test_build.py checks the file against the rule.
"""
import csv
import datetime
import hashlib
import itertools
import json
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
INDEX = ROOT / "site" / "index-data"
OUT = INDEX / "hypothesis.json"
WORDS = INDEX / "hypothesis-words.json"
SEED = 20261106
NPERM = 100_000
ALPHA = 0.05

# Country holding each language's point on the site's map (checked by hand against its lat/lon), and the
# Hofstede row used: the country itself, or the region covering it where the country has no IDV.
MAP_COUNTRY = {
    "de": ("Germany", "GER"), "en": ("United Kingdom", "GBR"), "fr": ("France", "FRA"), "es": ("Spain", "SPA"),
    "pt": ("Portugal", "POR"), "it": ("Italy", "ITA"), "ru": ("Russia", "RUS"), "zh": ("China", "CHI"),
    "ja": ("Japan", "JPN"), "ko": ("South Korea", "KOR"), "hi": ("India", "IND"), "ar": ("Saudi Arabia", "ARA"),
    "tr": ("Turkey", "TUR"), "id": ("Indonesia", "IDO"), "sw": ("Tanzania", "AFE"), "no": ("Norway", "NOR"),
    "ga": ("Ireland", "IRE"), "tl": ("Philippines", "PHI"), "vi": ("Vietnam", "VIE"), "fi": ("Finland", "FIN"),
    "qu": ("Peru", "PER"), "zu": ("South Africa", None), "mi": ("New Zealand", "NZL"), "haw": ("United States", "USA"),
    "jv": ("Indonesia", "IDO"), "iu": ("Canada", "CAN"),
}
REGIONS = {"ARA", "AFE"}
ALT_COUNTRY = {"es": "MEX", "pt": "BRA", "en": "USA", "ar": "MOR"}
DROP = {"Subject affixes on verb", "Optional pronouns in subject position"}
REQUIRED = {"Obligatory pronouns in subject position"}


def ranks(a):
    a = np.asarray(a, float)
    order = a.argsort(kind="mergesort")
    s = a[order]
    r = np.empty(len(a))
    i = 0
    while i < len(a):
        j = i
        while j + 1 < len(a) and s[j + 1] == s[i]:
            j += 1
        r[order[i : j + 1]] = (i + j) / 2 + 1
        i = j + 1
    return r


def perm_spearman(x, y):
    rx, ry = ranks(x), ranks(y)
    obs = float(np.corrcoef(rx, ry)[0, 1])
    rng = np.random.default_rng(SEED)
    shuffled = rng.permuted(np.tile(ry, (NPERM, 1)), axis=1)
    xc = rx - rx.mean()
    pc = shuffled - shuffled.mean(axis=1, keepdims=True)
    null = (pc @ xc) / (np.sqrt((pc**2).sum(axis=1)) * np.sqrt((xc**2).sum()))
    k = int((np.abs(null) >= abs(obs) - 1e-12).sum())
    return obs, (k + 1) / (NPERM + 1), null


def exact_groups(drop, req):
    s = np.array(list(drop) + list(req), float)
    r = ranks(s)
    nd, nr = len(drop), len(req)
    base = nd * (nd + 1) / 2
    u_obs = r[:nd].sum() - base
    mid = nd * nr / 2
    us = np.array([r[list(c)].sum() - base for c in itertools.combinations(range(nd + nr), nd)])
    p = float((np.abs(us - mid) >= abs(u_obs - mid) - 1e-9).mean())
    return u_obs / (nd * nr), p, us / (nd * nr), u_obs, len(us)


def size_fair(langs, key):
    x = np.log([l["size"] for l in langs])
    y = np.log([l[key] for l in langs])
    b, a = np.polyfit(x, y, 1)
    pred = a + b * x
    r2 = 1 - ((y - pred) ** 2).sum() / ((y - y.mean()) ** 2).sum()
    return {"a": float(a), "b": float(b), "r2": float(r2)}, {l["code"]: float(v) for l, v in zip(langs, np.exp(y - pred))}


def direction(value, neutral, predicted_below):
    if value == neutral:
        return "none"
    return "predicted" if (value < neutral) == predicted_below else "opposite"


def verdict(cd, pc, gd, pg):
    if cd == gd == "predicted" and pc < ALPHA and pg < ALPHA:
        return "Supported"
    if cd == gd == "opposite" and pc < ALPHA and pg < ALPHA:
        return "Contradicted"
    return "Not settled"


def read_csv(path):
    with open(path, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f, delimiter=";"))


def main():
    rule_text = (HERE / "RULE.md").read_text(encoding="utf-8")
    core = [s.strip() for s in rule_text.split("21 subfields: ", 1)[1].split(".", 1)[0].split(",")]
    hof_file = HERE / "hofstede-idv.csv"
    if not hof_file.exists():
        sys.exit("hofstede-idv.csv is not included in this repository (its terms allow research use only). "
                 "See build/hypothesis/README.md for how to recreate it.")
    hof = {r["ctr"]: (r["country"], int(r["idv"])) for r in read_csv(hof_file)}
    wals = {r["code"]: r for r in read_csv(HERE / "wals.csv")}

    man = json.loads((INDEX / "manifest.json").read_text(encoding="utf-8"))
    subs = json.loads((INDEX / "subfields.json").read_text(encoding="utf-8"))
    rows = sum((json.loads((INDEX / f"concept-list-{n}.json").read_text(encoding="utf-8")) for n in range(man["concept_list_parts"])), [])
    sub_of = {r[0]: subs[r[4]]["id"] for r in rows}
    corner_of = {r[0]: subs[r[4]]["corner"] for r in rows}
    sub_info = {s["id"]: s for s in subs}
    core_ids = {c for c, s in sub_of.items() if s in core}
    com_ids = {c for c, k in corner_of.items() if k == "community"}
    totals = {s: sum(1 for c in core_ids if sub_of[c] == s) for s in core}

    langs, core_words = [], {}
    for code, info in man["languages"].items():
        named = json.loads((INDEX / "lang" / code / "named.json").read_text(encoding="utf-8"))
        core_words[code] = {c: named[c] for c in named if c in core_ids}
        country, ctr = MAP_COUNTRY[code]
        alt = ALT_COUNTRY.get(code)
        w = wals[code]
        pron = "drop" if w["101A"] in DROP else "required" if w["101A"] in REQUIRED else "out"
        langs.append({
            "code": code, "language": info["name"], "grade": info["grade"], "tested": not info["thin"],
            "size": len(named), "core": sum(1 for c in named if c in core_ids), "com": sum(1 for c in named if c in com_ids),
            "sub_named": [sum(1 for c in named if sub_of.get(c) == s) for s in core],
            "map_country": country, "idv_row": hof[ctr][0] if ctr else "none fits", "idv": hof[ctr][1] if ctr else None,
            "idv_how": "none" if not ctr else "region" if ctr in REGIONS else "country",
            "alt_row": hof[alt][0] if alt else None, "alt_idv": hof[alt][1] if alt else None,
            "wals_id": w["wals_id"] or None, "wals_match": w["matched_by"] or None,
            "f39": w["39A"], "f45": w["45A"], "f101": w["101A"], "pron": pron,
            "pron_group": {"drop": "Can be dropped", "required": "Required", "out": "Left out"}[pron],
        })

    tested = [l for l in langs if l["tested"]]
    assert len(tested) == 20 and all(l["idv"] is not None for l in tested)
    fit_core, ratio_core = size_fair(tested, "core")
    fit_com, ratio_com = size_fair(tested, "com")
    no_en = [l for l in tested if l["code"] != "en"]
    fit_noen, ratio_noen = size_fair(no_en, "core")
    share = {l["code"]: l["core"] / l["size"] for l in tested}
    idv_main = {l["code"]: l["idv"] for l in tested}
    idv_alt = {l["code"]: (l["alt_idv"] if l["alt_idv"] is not None else l["idv"]) for l in tested}

    specs = [
        ("main", "Main test", tested, ratio_core, idv_main),
        ("community", "Whole Community theme", tested, ratio_com, idv_main),
        ("countries", "Other country picks", tested, ratio_core, idv_alt),
        ("no_english", "Without English", no_en, ratio_noen, idv_main),
        ("share", "Simple share", tested, share, idv_main),
    ]
    tests, null = [], {}
    for key, label, group, score, idv_of in specs:
        rho, p_rho, null_rho = perm_spearman([idv_of[l["code"]] for l in group], [score[l["code"]] for l in group])
        drop = [score[l["code"]] for l in group if l["pron"] == "drop"]
        req = [score[l["code"]] for l in group if l["pron"] == "required"]
        ps, p_g, null_ps, u, splits = exact_groups(drop, req)
        cd, gd = direction(rho, 0.0, True), direction(ps, 0.5, False)
        v = verdict(cd, p_rho, gd, p_g)
        same = cd == gd and cd != "none"
        abs_null = np.sort(np.abs(null_rho))[::-1]
        dev = np.round(np.abs(null_ps - 0.5), 9)
        d_crit = next(d for d in sorted(set(dev.tolist())) if (dev >= d - 1e-9).mean() < ALPHA)
        pairs_needed = int(np.ceil((0.5 + d_crit) * len(drop) * len(req) - 1e-9))
        tests.append({
            "key": key, "label": label, "n_culture": len(group), "rho": rho, "p_culture": p_rho, "culture_dir": cd,
            "n_drop": len(drop), "n_required": len(req), "pairs": len(drop) * len(req), "pairs_won": u,
            "share_won": ps, "p_grammar": p_g, "grammar_dir": gd, "splits": splits,
            "verdict": v, "case": {"Supported": "supported", "Contradicted": "contradicted"}.get(v, "same_way" if same else "split"),
            "dir": cd if same else "mixed", "clears": ["neither", "one", "both"][int(p_rho < ALPHA) + int(p_g < ALPHA)],
            "rho_crit": float(abs_null[int(ALPHA * (NPERM + 1)) - 1]), "pairs_needed": pairs_needed,
        })
        if key == "main":
            edges = np.linspace(-1, 1, 41)
            counts, _ = np.histogram(null_rho, bins=edges)
            null["culture"] = [{"lo": round(float(edges[i]), 6), "hi": round(float(edges[i + 1]), 6), "n": int(counts[i])} for i in range(40)]
            vals, cnt = np.unique(np.round(null_ps, 6), return_counts=True)
            null["grammar"] = [{"share": float(v), "n": int(c)} for v, c in zip(vals, cnt)]

    for l in langs:
        l["score"] = ratio_core.get(l["code"])
        l["share"] = l["core"] / l["size"]
        l["expected"] = float(np.exp(fit_core["a"] + fit_core["b"] * np.log(l["size"]))) if l["tested"] else None

    result = {
        "run": {
            "rule_sha256": hashlib.sha256((HERE / "RULE.md").read_bytes()).hexdigest(),
            "ran_utc": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
            "index_v": man["v"], "seed": SEED, "shuffles": NPERM, "alpha": ALPHA,
            "core_concepts": len(core_ids), "community_concepts": len(com_ids), "fit_slope": fit_core["b"],
            "fit_r2": fit_core["r2"],
        },
        "subfields": [{"id": s, "name": sub_info[s]["name"], "corner": sub_info[s]["corner"], "total": totals[s]} for s in core],
        "languages": langs,
        "tests": tests,
        "null": null,
    }
    OUT.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    # The words behind the score, loaded only when the page's word panel comes into view: per core concept its
    # subfield (index into subfields), label, auto-label flag and reach; per language its word files' entries.
    meta = {r[0]: r for r in rows}
    sub_index = {s: i for i, s in enumerate(core)}
    words = {"concepts": {c: [sub_index[sub_of[c]], meta[c][1], meta[c][2], meta[c][3]] for c in sorted(core_ids)},
             "words": core_words}
    WORDS.write_text(json.dumps(words, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    for t in tests:
        print(f"{t['label']:24} rho={t['rho']:+.3f} p={t['p_culture']:.4f} | won {t['pairs_won']}/{t['pairs']} p={t['p_grammar']:.4f} -> {t['verdict']}")


if __name__ == "__main__":
    main()
