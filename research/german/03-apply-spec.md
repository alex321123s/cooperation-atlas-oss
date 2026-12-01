# Applying the research to German: spec

5 Nov 2026. Goal: the German profile shows how German names cooperation (each word's status, history and where cooperation actually lives) instead of a bare score. Facts come only from research/german/01 and 02 or from sources you check yourself (record URL and date). Never invent a source; if unsure, mark the entry unverified.

## 1. Data model (all languages)
New optional fields per entry:
- naming: word | compound | phrase | regional | legal | loan | none
- status: everyday | learned | specialist | regional | legal | historical | loaded | borrowed | new | unreviewed (default unreviewed)
- variety: DE | AT | CH | BY or a region name, when a form is not nationwide in Germany
- dictionary: source and edition or check date, e.g. "DWDS (eWDG 1967)", "Duden online, checked 2026-11-05"
- alternatives: list of {text, naming, status, variety, note, source} for other ways to say it (regional, legal, loaded, loans)
- biography: id of a word biography, if any
In concepts.yaml:
- source_lang for concepts named after a pilot language's word: de for common-land, cooperative-business, rivalry-competition, joy-at-misfortune, longing-for-far-places, sheltered-warmth, embarrassment-for-others, end-of-working-day, supposedly, probably; qu for unpaid-community-work-day (minka) and reciprocal-labour-exchange (ayni); vi for older-sibling-address
- kind: rivalry for rivalry-competition and neighbour-success-envy

## 2. Scoring (same rule for every language)
- 1 point: everyday or legal word, or a compound with its own headword
- 0.5: fixed phrase; regional, historical ("veraltet"), learned-and-rare or specialist word; loaded word (shown with a warning)
- 0: none; generic or loose matches that don't name the concept (e.g. Aufteilung for sharing out a harvest); unverified entries in a reviewed language
- Home concepts (source_lang = that language) are shown but not counted in that language's own score.
- kind: rivalry concepts count in no corner; show them in a separate "Rivalry words" list on each profile.
- Languages not yet reviewed keep the old points (word 1, phrase 0.5) and show "not yet reviewed". German is the first reviewed language.
- Show each corner as "x of y concepts" with a status breakdown, not a bare percentage.

## 3. German re-tags
Check each against DWDS or Duden; if a label differs, follow the dictionary and note it.
Community:
- unpaid-community-work-day: Gemeinwerk, regional (CH), 0.5. Alternatives: Rama dama (BY), Subbotnik (GDR loan, historical), Hand- und Spanndienste (legal, compulsory; BayGO Art. 24, GemO BW § 10), Dreck-weg-Tag (Düsseldorf event name). Gap note: no positive, everyday, nationwide noun in Germany.
- reciprocal-labour-exchange: none (0). Alternatives: Hilfe auf Gegenseitigkeit (descriptive phrase), Tauschring (institution), Muskelhypothek (banking term).
- common-land: Allmende, historical ("veraltet"), home concept. Note the commons revival; alternatives Gemeindeland, Gemeingut, Commons (loan).
- mutual-aid-in-crisis: Nachbarschaftshilfe, everyday and legal, 1.
- pooling-money-for-a-cause: zusammenlegen (everyday verb, Duden), 1. Alternative: Spendenaktion (charity drive, partial match).
- person-through-others: none.
- cooperative-business: Genossenschaft, everyday and legal (§ 1 GenG), home concept.
- sharing-out-harvest: none (Aufteilung is generic).
- rivalry-competition (Wettbewerb, Konkurrenz) and neighbour-success-envy (Missgunst, Neid): Rivalry words list.
Relationships:
- in-group-out-group: Eigengruppe/Fremdgruppe, specialist ("besonders Soziologie, Psychologie"), 0.5.
- neighbour-as-obligation: regional: Notnachbar (Münsterland), Nachbarschaften (Kruft, since 1842), 0.5.
- kinship-belonging: Verwandtschaft covers kin only, partial match, 0.5.
- child-in-laws-parents (Gegenschwiegereltern) and people-you-eat-with (Tischgesellschaft): check frequency and labels; rare or formal = 0.5.
Feelings:
- joy-at-misfortune, longing-for-far-places, sheltered-warmth, embarrassment-for-others: home concepts; list them under "gives".
- obligation-of-gratitude: Dankesschuld; check; rare or learned 0.5, not attested 0.
Respect:
- self-lowering-apology: Abbitte; check the label (likely gehoben or veraltend), 0.5 if marked.
- title-instead-of-name: "Herr Doktor", phrase, 0.5.
Nature and time:
- end-of-working-day: Feierabend, home concept.
- named-meal-rest-times: Mittagsruhe, everyday, 1; Brotzeit as a southern regional alternative.
- landscape-directions: bergauf and seewärts exist, but German gives directions by left and right; partial, 0.5.
Knowledge:
- supposedly (angeblich) and probably (wohl): home concepts.
- teaching-by-an-elder: Mentor, loose match, 0.5.
- seen-with-own-eyes: "mit eigenen Augen", phrase, 0.5.
Every other entry: confirm the status and add the dictionary source; if it can't be checked, 0 and "needs checking".

## 4. Where German cooperation lives
New section on the German profile, not scored. Build it from 02's Layers table and figures: Vereine, cooperatives, UNESCO, fire brigades, Freiwilligensurvey, statutes, Ehrenamt, Mitbestimmung, idioms, regional words, loans and coinages. Each item: word, gloss, status, variety, source.

## 5. Ten German word biographies
data/biographies/de/<id>.yaml plus a biography page: Kollaboration, Gemeinschaft (with Volksgemeinschaft), Genosse and Genossenschaft, Kamerad and Kameradschaft, Fron and Fronarbeit, Allmende, Gemeinwerk, Verein, Ehrenamt, Solidarität. Fields: headword, plain gloss, senses (dictionary labels and dates), timeline (dated events), political life (one or more of: branding, civic campaign, legal codification, coercion, regime use, reclaiming), today (status and frequency notes), related words and workarounds, sources (URLs), confidence. 150 to 250 words each, from the digests; Verein, Ehrenamt and Solidarität may need extra checked sources, otherwise keep them short.

## 6. Reclaimable words (German)
Gemeinwerk (could travel beyond Switzerland), Allmende (commons movement; freed from "Tragik der Allmende"), the neutral sense of Kollaboration (science, art, software), Nachbarschaft duties and the Notnachbar, Rocknstubn (revived in 2000), zusammenhelfen (AT). Each: why it is dormant, regional or tainted; who is reviving it; source. Link it to the From word to practice idea in the README.

## 7. UI and Methods
- Banner on every page: "Pilot: scores are being revised. German reviewed 5 Nov 2026; English, Vietnamese and Quechua not yet."
- German profile: hexagon titled "How German names cooperation"; each corner shows "x of y" with the status breakdown; clicking a corner lists the counted concepts with status badges; home concepts marked; separate Rivalry words list; gap cards read "No positive everyday word for X", then the workarounds and why they fall short; gives adds institution words, regional words and new coinages; new sections: Where German cooperation lives, Word biographies, Reclaimable words.
- Methods page: the new rule, statuses, home concepts, the rivalry list, dictionary dating, and the caveats that frequency curves count spellings not senses and that DWDS curves need a login since 8 June 2026 (https://www.dwds.de/d/plot). No live DWDS charts.
