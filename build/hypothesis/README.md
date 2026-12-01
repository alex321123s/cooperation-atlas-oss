# The cooperation test

The Hypothesis tab on `numbers.html` reads `site/index-data/hypothesis.json`, which `hypothesis.py` writes.

- `RULE.md`: the claim, the score, the two yardsticks, the chance test and the verdict rule, written down on
  6 Nov 2026 before any score was set against a culture or grammar value. The page shows the start of its
  SHA-256 so the rule it ran under can be checked. Change the rule and it is a new test, not this one.
- `hypothesis.py`: applies the rule to the index. Needs numpy. Run `python3 build/hypothesis/hypothesis.py`;
  the shuffles are seeded, so a rerun on the same index gives the same numbers.
- `hofstede-idv.csv` (**not included in this public repository**): the individualism (IDV) scores used, copied from
  Geert Hofstede's dimension data matrix, file `6-dimensions-for-website-2015-08-16`
  (https://geerthofstede.com/research-and-vsm/dimension-data-matrix/). Its terms allow research use without
  permission and ask for contact before commercial use, so it is not redistributed here under MIT. To rerun the test,
  download that file and save the rows you need as `hofstede-idv.csv` in this folder: semicolon-separated, columns
  `ctr;country;idv` (`ctr` = Hofstede's country code). The published result (`site/index-data/hypothesis.json`)
  quotes the IDV value used for each of the languages, as the live page does.
- `wals.csv`: WALS features 39A (inclusive/exclusive), 45A (politeness in pronouns) and 101A (expression of
  pronominal subjects) for the 26 languages, from WALS Online (Dryer and Haspelmath, eds., 2013,
  https://wals.info), CC BY 4.0. Matched by the map point's glottocode, else by ISO 639-3 code.

`build/test_build.py` (class `Hypothesis`) checks the results file: it names this rule, its counts match the
word files, every verdict follows the rule, and the main test's score, correlation and grammar test recompute.
