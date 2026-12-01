# Cooperation Atlas

A static website comparing how languages name concepts of living together: the data, the score
calculation and the pages. Live: <https://languages.c2-innovate.de/>

**Status (December 2026):** a working research prototype, not a finished reference work. German is the one
language whose curated profile has been reviewed by a person; English, Quechua and Vietnamese have curated pilot
files; everything in the full index (`site/index-data/`) is machine-classified and marked as such on the site.
The generator of the full index is not included (see [Full index](#full-index)). The cooperation hypothesis test
can't be rerun from this repository alone, because one input file is not redistributable
(see [build/hypothesis/README.md](build/hypothesis/README.md)).

**How it was built:** designed and directed by me, with most of the code and data plumbing written together with
Claude (Anthropic's coding agent); the original history shows 36 of 39 commits co-authored with it. Word labels in
the full index come from language models and are labelled as machine-made on the site (Methods page). This
repository starts with a fresh history.

**Kurz auf Deutsch:** Eine statische Website, die vergleicht, wie Sprachen Begriffe des Zusammenlebens benennen
(Daten, Punkteberechnung, Seiten). Status: Forschungsprototyp; nur das deutsche Profil ist von Hand geprüft, der
große Index ist maschinell erstellt und so gekennzeichnet. Code unter MIT, Indexdaten unter CC BY-SA 4.0.

## Licences

- **Code** (`build/`, `site/*.html|js|css`): MIT, see [LICENSE](LICENSE).
- **Full index data** (`site/index-data/`): derived from Wiktionary (via kaikki.org) and wordfreq, so it stays under
  **CC BY-SA 4.0**, see [site/index-data/LICENSE.txt](site/index-data/LICENSE.txt). Every word links to its
  Wiktionary entry, where the authors are credited.
- **Fonts** (`site/fonts/`): Fraunces, Alegreya Sans, Literata and Noto, **SIL Open Font License 1.1**, see [site/fonts/OFL.txt](site/fonts/OFL.txt).
- **`build/hypothesis/wals.csv`**: from WALS Online (Dryer and Haspelmath, eds., 2013), **CC BY 4.0**.
- **Curated files** (`data/`, `research/`): my own selection and wording, MIT like the code; the facts in them
  cite their sources (mostly Wiktionary, dictionaries and published research, see the `source` fields).
- **Hofstede IDV values** (the `idv` numbers in `site/index-data/hypothesis.json`, one per language/country used):
  third-party values from Geert Hofstede's published dimension data matrix (file `6-dimensions-for-website-2015-08-16`,
  https://geerthofstede.com/research-and-vsm/dimension-data-matrix/; Hofstede, Hofstede and Minkov, *Cultures and
  Organizations*, 3rd ed., 2010). They are quoted to show the test result and are **not covered by the MIT licence**;
  their use is governed by the authors' terms (research use free, commercial use: ask the authors).
- Not included: the Hofstede source table `build/hypothesis/hofstede-idv.csv` (research use only).

```
data/concepts.yaml        the concept list, 10 per corner
data/languages/<code>.yaml  one file per language
data/where-it-lives/<code>.yaml  where cooperation lives in a language, not scored
data/biographies/<code>/<id>.yaml  word biographies, not scored
data/reclaimable/<code>.yaml  dormant, regional or tainted words, not scored
build/build.py            validates the YAML and writes site/data.json
build/test_build.py       tests
build/test_site.mjs       renders the pages against site/data.json with a stand-in for the DOM
site/                     the pages, and site/data.json as build output
```

## Commands

```
python3 build/build.py          # validate and write site/data.json
python3 build/build.py --check  # validate only
python3 build/test_build.py     # run the tests, including build/test_site.mjs if node is there
```

Needs Python 3 and PyYAML. Invalid data prints one line per problem and exits with code 1.

## Data format

`data/concepts.yaml` has a `concepts` list. Each concept has:

| Field | Value |
|---|---|
| `id` | kebab-case, unique |
| `corner` | `community`, `relationships`, `feelings`, `respect`, `nature-time` or `knowledge` |
| `meaning` | one line of English |
| `source_lang` | optional: code of the pilot language whose word names the concept (its home language) |
| `kind` | optional: `rivalry` for concepts that count in no corner |
| `short` | optional: a short noun phrase that fits "No positive everyday word for ...". Every concept has one |

Each language file has the header fields `language`, `code` (must match the file name), `group`
(`major` or `collaborative`) and `entries`, with exactly one entry per concept. An optional `notes`
field holds a language-level note in plain text; it reaches `site/data.json` as `notes` (empty if
the language has none). `reviewed: true` with `reviewed_on: 'YYYY-MM-DD'` (quoted) marks a language
as reviewed; it decides how the language is scored (see Scoring). Leave both out until then.

| Field | Value |
|---|---|
| `concept` | a concept id |
| `form` | `word`, `phrase` or `none` |
| `text` | the word or phrase; empty for `none` |
| `literal` | literal gloss, empty if not known for sure |
| `example` | example in the language, may be empty |
| `practice` | optional: a note on a lived custom |
| `audio` | empty for now |
| `source` | the reference actually checked, or `unverified` |
| `confidence` | `high`, `medium` or `low` |
| `naming` | optional: `word`, `compound`, `phrase`, `regional`, `legal`, `loan` or `none` |
| `status` | optional: `everyday`, `learned`, `specialist`, `regional`, `legal`, `historical`, `loaded`, `borrowed`, `new` or `unreviewed` (the default) |
| `match` | optional: `partial` (names only part of the concept) or `generic` (a loose word that doesn't name it) |
| `variety` | optional: `DE`, `AT`, `CH`, `BY` or a region name, when the form is not nationwide in Germany |
| `dictionary` | optional: source and edition or check date, e.g. `DWDS (eWDG 1967)`, `Duden online, checked 2026-11-05` |
| `alternatives` | optional: list of other ways to say it. Each has `text` and `source` (or `unverified`), and optionally `naming`, `status`, `variety`, `note` |
| `note` | optional: a remark on the entry, such as where a dictionary differs from the spec. Starts with "Needs checking:" if the entry could not be checked |
| `gap_note` | optional: why the language has no plain word here, for the gap cards. It makes the concept a gap even if the language has a word |
| `biography` | optional: id of a word biography |

`naming` has to fit `form`: `word` and `compound` need form `word`, `phrase` needs form `phrase`,
and `none` goes with form `none`. `regional`, `legal` and `loan` work with `word` or `phrase`.
`match` needs an entry with text. Every field above is checked by the build.

### What counts as a word

- `word`: one lexical unit, meaning a single word or a compound that has its own dictionary
  headword. Spaces do not decide this. Vietnamese puts a space between syllables, so *hợp tác xã*
  is one word, and the same rule makes English *extended family* a word.
- `word` also needs a real fit: *before* and *vor* mean both "in front" and "earlier", as does
  Vietnamese *trước*, but none of these shows that the past is thought of as ahead.
- `phrase`: a usual multi-word expression without its own headword, or a grammatical ending that
  carries the meaning but cannot stand alone (Quechua *-mi*, *-si*).
- `none`: no such word or phrase was found. A paraphrase that any language could make does not
  count. **`none` means "not found in the references checked", not "the language lacks it"**,
  unless its source says so (for example WALS on pronouns).

### Sources and confidence

Sources are never invented. An entry is only sourced if the reference was actually consulted.

- `high`: the meaning is confirmed in an edited dictionary (DWDS, Cambridge) or a typological
  database (WALS), or in two independent references, and fits the concept directly.
- `medium`: confirmed in one community or compiled reference (Wiktionary, VDict, runasimi.de), or
  the fit is only partial, or the word is regional, historical or rare rather than everyday.
- `low`: not verified. `source` must be `unverified`, and the build enforces this.

WALS has no Southern Quechua data for these features (its Quechua is Imbabura, which differs),
so it is not used for `qu`. German and English examples are written for this project. Vietnamese
and Quechua examples are only ever taken from a source, so most are empty.

### Where cooperation lives

`data/where-it-lives/de.yaml` feeds the section "Where German cooperation lives" on the German
profile. It reaches `site/data.json` as the language's `where_it_lives` (`null` for a language
without a file). **It is not scored**: no scoring code reads it, and a test proves that changing it
leaves every score the same.

The file has `language`, `checked` (quoted date), `intro` and `layers`. Each layer has `id`,
`title`, `summary` and `items`. Each item has:

| Field | Value |
|---|---|
| `word` | the word or phrase, unique in the file |
| `gloss` | plain English meaning |
| `status` | one of the entry statuses. An item keeps its own status even where its layer suggests another, because the dictionary decides. `unreviewed` means neither DWDS nor Duden has an entry |
| `variety` | `DE` when nationwide, otherwise `AT`, `CH`, `BY`, `GDR` or a region name |
| `source` | text with at least one URL, or `unverified` |
| `figure` | optional: a sourced number or date |
| `note` | optional: a remark, such as where a dictionary differs from the research digest |

### Word biographies

`data/biographies/de/<id>.yaml` holds one word's history. Biographies reach `site/data.json` as the
language's `biographies`, keyed by id in spec order (empty for a language without any). **They are
not scored**: a test proves that removing them changes no score.

| Field | Value |
|---|---|
| `id` | must match the file name; `language` must match the folder |
| `checked` | quoted date of the last check |
| `headword`, `gloss` | the word or words, and a plain English meaning |
| `senses` | list of `word`, `text`, `label` (the dictionary's own label, or `no label`), `dictionary` (source, edition, check date), `source`, optional `date` |
| `timeline` | list of `date`, `event`, `source`, oldest first |
| `political_life` | list of `value`, `note`, `source`. `value` is one of `branding`, `civic campaign`, `legal codification`, `coercion`, `regime use`, `reclaiming` |
| `today` | `status` (one of the entry statuses), `frequency`, `note` |
| `related` | related words and workarounds: list of `word`, `note`, `source` |
| `sources` | list of `title`, `url`, `via`. `via` is `research/german/01`, `research/german/02`, or `checked` with a quoted `checked` date. `checked` means the page was read in the run that wrote the file |
| `confidence` | `high`, `medium` or `low`; optional `confidence_note` |

Every `source` must be a URL from the file's `sources` list, or `unverified`. The prose (gloss,
sense texts, events, notes, today) must come to 150 to 250 words. An entry's `biography` must name
a biography that exists or one of the ten planned in `BIOGRAPHY_ORDER`.
A `where-it-lives` item may name one too, in an optional `biography` field.

`site/biography.html?lang=de&id=<id>` shows every field, with a note on confidence (a stronger one
when it is low). Word cards and where-it-lives items link to it when their biography exists.

### Reclaimable words

`data/reclaimable/de.yaml` reaches `site/data.json` as the language's `reclaimable` (`null` for a
language without a file). **It is not scored**: a test proves that removing it changes no score.

The file has `language`, `checked` (quoted date), `intro` and `items`. Each item has:

| Field | Value |
|---|---|
| `id` | lower-case, unique in the file |
| `word`, `gloss` | the word and a plain English meaning |
| `status`, `variety` | as on an entry; a word shared with where-it-lives has the same status there |
| `condition` | `dormant`, `regional` or `tainted` |
| `why` | why it is in that condition |
| `reviving` | who is reviving it. If nobody was found, it says so |
| `practice` | the practice the word points to |
| `confidence` | `high`, `medium` or `low` |
| `sources` | list of `title`, `url`, `via`, as in a biography |
| `note`, `biography` | optional: a remark, and the id of a word biography |

## From word to practice

A word can help bring a practice back. The reclaimable words are where the site shows that.

## Scoring

The same rule applies to every language. Per language and corner:

```
score = points / possible x 100
```

`possible` is the number of concepts the corner counts for that language:

- **Home concepts** (`source_lang` is this language) are shown but not counted in its own score.
  They still count for every other language.
- **Rivalry concepts** (`kind: rivalry`) count in no corner, for any language. They stay out of
  `gaps` and `gives` and have their own "Rivalry words" list on each profile.

Points depend on whether the language is reviewed. German is the first reviewed language.

**Not yet reviewed:** word 1, phrase 0.5, none 0, whatever else the entry says. Confidence does not
change the score. The pages show "not yet reviewed".

**Reviewed:**

| Points | Entry |
|---|---|
| 1 | `status` `everyday` or `legal`, with form `word`: an everyday or legal word, or a compound with its own headword |
| 0.5 | form `phrase`; `naming: regional`; `match: partial`; or `status` `regional`, `historical`, `learned`, `specialist`, `loaded` (shown with a warning), `borrowed` or `new` |
| 0 | form `none`; `match: generic`; source `unverified`; or `status` left at `unreviewed` |

The lowest rule wins: a compound with status `specialist` earns 0.5, and an unverified entry earns 0
whatever its status. The apply spec gives no points for `borrowed` and `new`, so they earn 0.5: only
everyday and legal words reach 1. A loan that has become everyday is `naming: loan`, `status:
everyday` and earns 1. `match` is not in the spec either; it carries the spec's "partial match, 0.5"
and "generic, 0".

Each corner in `site/data.json` has:

| Field | Value |
|---|---|
| `points`, `possible`, `score` | as above |
| `named` | concepts that earned points |
| `summary` | "x of y concepts": `named` of `possible`, the way a corner is shown |
| `statuses` | how many counted concepts have each status, adding up to `possible`. Concepts that earned nothing are under `none`, `generic` or `needs-checking` |
| `counted` | the concepts counted |
| `home` | home concepts of this corner, shown but not counted |

Each entry also gets its `status` (with the default filled in), its `points`, `scoring` (`counted`,
`home` or `rivalry`), `breakdown` (its key in `statuses`) and `holds_word`: it is a word that names the
concept. In a reviewed language a word that earned nothing doesn't.

Two scoring decisions, made on 2026-11-04:

1. **Compounds with spaces:** a compound counts as a `word` if it has its own dictionary headword,
   whether or not it is written with spaces. Vietnamese puts a space between syllables, so a
   spelling-based rule would judge it by a different standard. English *extended family* and
   Vietnamese *đại gia đình* are both words.
2. **Quechua evidential suffixes:** *-mi* and *-si* stay at `phrase` (0.5). They are word endings,
   not standalone words, so they do not count as words even though they are part of the grammar.
   The Quechua language note in `data/languages/qu.yaml` explains this to readers.

Per language, `site/data.json` also stores:

- `gaps`: concepts where it holds no word while at least one other language does, and every concept
  with a `gap_note`.
- `gives`: concepts where it holds a word, at most one other language does, and it is not a gap.
- `confidence`: how many entries are high, medium and low.

- `notes`: the language-level note, empty if there is none.
- `reviewed`, `reviewed_on`: the review mark; `false` and empty if not yet reviewed.
- `home`, `rivalry`: the concepts left out of its corners, as above.

Both lists depend on which languages are in the data, so they change as languages are added.

`where_it_lives.gives` holds what the Gives section adds: institution words, regional words and new
coinages, picked from the layers in `GIVES_LAYERS`. It stays inside `where_it_lives`, so that file
still can't change anything else.

## Pages

The profile shows each corner as "x of y concepts" with its status breakdown, on the hexagon and as a
button; the hexagon's shape uses `score`. Opening a corner lists its concepts with status badges.
Loaded words carry a warning wherever they appear. A reviewed language gets gap cards ("No positive
everyday word for ...", then the workarounds and why they fall short); the others keep the plain gaps
list. Both have the Rivalry words list. Compare shows "x of y" too, and says so when a reviewed and a
not yet reviewed language are side by side.

## Full index

`site/index-data/` is generated by a separate index pipeline from Wiktionary extracts (kaikki.org) and frequency
data. **That generator is not part of this repository** (it runs on about 18 GB of raw dumps); only its output is
committed here. Nothing in `site/index-data/` is edited by hand. The pages `full-index.html`, `concept-index.html` and the index tab on `language.html` read it, as do the
map on the start page, the lower half of Compare and the index section of Methods. Numbers on these pages come only
from that data.

`manifest.json` is fetched fresh and holds the data version `v`, the counts and one record per language. Every other
file is fetched on demand with `?v=<v>`, so a refresh gets past any cache without touching the pages. Files stay under
about 1 MB. `concepts/NNNN.json` holds concept pages (shard = FNV-1a of the id, mod `concept_shards`),
`lang/<code>/` profiles, the concepts a language names and its library rows, `search/NNN.json` headwords by
their first letters, `concept-list.json` all concepts. Rows are arrays: see `word_row` and `rowFromLanguage`.
Index words are machine-classified; German stays the one reviewed language, and its curated profile is unchanged.
The start page, the index pages and Methods don't load `data.json`.

## Deployment

Live at <https://languages.c2-innovate.de/>. `site/` is plain static files: any static web server can serve it
(for a local look: `python3 -m http.server -d site 8000`). There is no build step for the pages. After
changing data, run `python3 build/build.py` to rewrite `site/data.json`.

The German profile was reviewed on 2026-11-05.

Cloudflare caches `app.js` and `style.css` for up to four hours but not the HTML or `data.json`, so
each page loads them with a `?v=` version. When either file changes, set a new version on all pages
in the same commit, or new pages run against the old script.
