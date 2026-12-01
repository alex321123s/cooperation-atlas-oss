# Cooperation hypothesis: the rule, fixed before the test ran

Written 6 Nov 2026, before any score was set against a culture or grammar value.

## Claim
Languages of more community-minded cultures name more cooperation concepts than languages of more individualist cultures, beyond what dictionary size explains.

## Score
- Cooperation core: the 687 index concepts in 21 subfields: com-food-sharing, com-mutual-labour, com-mutual-aid, com-cooperation, com-reciprocity, com-gift, com-commons, com-pooling, com-assembly, com-consensus, com-solidarity, com-fair-share, com-taking-turns, com-collective-we, com-volunteer, com-care-needy, com-shared-work-food, com-duty, com-trust-group, fam-fictive-kin, fam-address.
- Size: all index concepts the language names (lang/<code>/named.json).
- Size-fair score: core concepts named divided by what languages of that size usually name. "Usually" is a straight line fitted to log(core named) against log(size) across the 20 tested languages (least squares). Above 1 means more than its size predicts.

## Tested languages
The 20 with strong or moderate evidence. The 6 thin ones (Quechua, Zulu, Māori, Hawaiian, Javanese, Inuktitut) are shown greyed and not counted.

## Culture yardstick
Hofstede individualism (IDV), official dimension data matrix 2015 (file 6-dimensions-for-website-2015-08-16; IDV is the same in the 2015-12-08 0-100 release), for the country where the site's map places the language. Where that country has no IDV, the regional score that covers it: Arabic -> Arab countries (Saudi Arabia has none), Swahili -> Africa East (Tanzania has none).
Prediction: more individualism goes with lower scores (Spearman rank correlation below 0).

## Grammar yardstick
WALS 101A (Dryer 2013), matched by the map point's glottocode, else by ISO 639-3 code (Indonesian: ind). If several WALS entries share the glottocode, the one that codes these features.
- Pronoun can be dropped: "Subject affixes on verb" or "Optional pronouns in subject position".
- Pronoun required: "Obligatory pronouns in subject position".
- Mixed or not coded: left out of this yardstick.
Prediction: can-drop languages outscore pronoun-required languages in more than half of all cross-group pairs.

## Chance test
- Culture: shuffle the scores across the languages 100,000 times (seed 20261106); p = share of shuffles with a correlation at least as far from 0 as the real one.
- Grammar: every possible split of the languages into groups of the same sizes (exact); p = share of splits at least as far from an even split as the real one.
- Both two-sided. Likely chance = p of 0.05 or more.

## Verdict
- Supported: both yardsticks point the predicted way and both have p below 0.05.
- Contradicted: both point the opposite way and both have p below 0.05.
- Not settled: anything else.

## Checks that do not change the verdict
1. Whole Community theme (2,393 concepts) instead of the core.
2. Other country picks: Spanish -> Mexico, Portuguese -> Brazil, English -> U.S.A., Arabic -> Morocco.
3. Without English (it is the language of the glosses).
4. Simple share (core named / size) instead of the size-fair score.

## Shown, not tested
WALS 39A (inclusive/exclusive "we") and 45A (politeness in pronouns).
