/* Languages: shared JS for every page.
   Draws the header and footer, loads data.json once, and runs the current
   page's function, chosen by <body data-page="...">. To add a page, add a
   function to `pages` below. */

"use strict";

// Folder this script is served from. Links and data.json resolve against it,
// so they also work from 404.html, which can appear at any URL depth.
const BASE = new URL(".", document.currentScript.src);

const NAV = [
  { label: "Start", href: "index.html" },
  { label: "Full index", href: "full-index.html" },
  { label: "Compare", href: "compare.html" },
  { label: "Methods", href: "methods.html" },
  { label: "Contribute", href: "contribute.html" },
];

const CONTACT_EMAIL = "languages@c2-innovate.de";

const CORNER_LABELS = {
  community: "Community",
  relationships: "Relationships",
  feelings: "Feelings",
  respect: "Respect",
  "nature-time": "Nature and time",
  knowledge: "Knowledge",
};

const FORM_LABELS = {
  word: "Word",
  phrase: "Phrase",
  none: "Not found in the references checked",
};

// How a corner's status breakdown reads. Besides the entry statuses, the build
// uses generic, needs-checking and none for entries that earn nothing.
const STATUS_LABELS = {
  everyday: "everyday",
  learned: "learned",
  specialist: "specialist",
  regional: "regional",
  legal: "legal",
  historical: "historical",
  loaded: "loaded",
  borrowed: "borrowed",
  new: "new",
  unreviewed: "not yet reviewed",
  generic: "generic match",
  "needs-checking": "needs checking",
  none: "not found",
};

// How an alternative's naming reads when it has no status of its own.
const NAMING_LABELS = {
  word: "word",
  compound: "compound",
  phrase: "phrase",
  regional: "regional",
  legal: "legal",
  loan: "loan",
};

/* Helpers */

// The site's data, fetched at most once per page view.
let dataPromise = null;

function loadData() {
  if (!dataPromise) {
    dataPromise = fetch(new URL("data.json", BASE)).then((response) => {
      if (!response.ok) throw new Error(`data.json: HTTP ${response.status}`);
      return response.json();
    });
  }
  return dataPromise;
}

// Builds an element. Text goes in as text, never as HTML, so entries from
// data.json can't inject markup. Example: el("a", { href: "x" }, "Label").
function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    node.setAttribute(name, value);
  }
  node.append(...children);
  return node;
}

// A value from the query string, or "" if it isn't there.
function param(name) {
  return new URLSearchParams(location.search).get(name) || "";
}

// URL of a site page: pageUrl("language.html", { code: "de" }).
function pageUrl(file, params = {}) {
  const url = new URL(file, BASE);
  url.search = new URLSearchParams(params).toString();
  return url.href;
}

// All languages, sorted by name.
function languageList(data) {
  return Object.values(data.languages).sort((a, b) =>
    a.language.localeCompare(b.language, "en"),
  );
}

function findConcept(data, id) {
  return data.concepts.find((concept) => concept.id === id);
}

function findEntry(language, conceptId) {
  return language.entries.find((entry) => entry.concept === conceptId);
}

function cornerLabel(id) {
  return CORNER_LABELS[id] || id;
}

function formLabel(form) {
  return FORM_LABELS[form] || form;
}

// A concept's meaning as a link to its page.
function conceptLink(data, id) {
  return el("a", { href: pageUrl("concept.html", { id }) }, findConcept(data, id).meaning);
}

/* Hexagon */

const SVG_NS = "http://www.w3.org/2000/svg";

// Same as el(), for SVG elements.
function svgEl(tag, attributes = {}, ...children) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) {
    node.setAttribute(name, value);
  }
  node.append(...children);
  return node;
}

/* Motion: elements marked data-anim get `is-in` once they scroll into view, which starts their reveal in style.css.
   The page is complete without it: <html> only has `motion-ok` when reduced motion is off (a script in <head>), the
   hidden start states live under that class, and after 2.5 s every marked element is revealed, in view or not. */

const reveal = (() => {
  if (typeof window === "undefined" || !document.documentElement) return (node) => node.classList.add("is-in");
  const on = document.documentElement.classList.contains("motion-ok");
  let late = !on || !("IntersectionObserver" in window);
  const seen = on && !late
    ? new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("is-in");
          seen.unobserve(entry.target);
        }
      }, { rootMargin: "0px 0px -8% 0px" })
    : null;
  setTimeout(() => {
    late = true;
    for (const node of document.querySelectorAll("[data-anim]")) node.classList.add("is-in");
  }, 2500);
  return (node) => (late ? node.classList.add("is-in") : seen.observe(node));
})();

/* Signs: the six corners' drawings (Torres Garcia's universal signs), drawn once into a hidden sprite. */

const SIGN_ID = {
  community: "sign-fish",
  relationships: "sign-house",
  feelings: "sign-heart",
  respect: "sign-hands",
  "nature-time": "sign-sun",
  knowledge: "sign-eye",
};

// The full index names two corners differently ("family", "nature") and adds the rivalry list, which has no sign.
const CORNER_ALIAS = { family: "relationships", nature: "nature-time" };

const SIGN_PATHS = {
  "sign-house": ["M8 26 L27 10 L46 26 V46 H8 Z", "M22 46 V32 H32 V46"],
  "sign-sun": ["M27 4V12M27 42V50M4 27H12M42 27H50M11 11L16 16M38 38L43 43M43 11L38 16M16 38L11 43"],
  "sign-hands": ["M8 34 C 14 26, 22 24, 27 28 C 32 24, 40 26, 46 34", "M10 40 H44"],
  "sign-fish": ["M8 27 C 18 14, 34 14, 42 27 C 34 40, 18 40, 8 27 Z M42 27 L50 18 V36 Z"],
  "sign-heart": ["M27 44 C 10 32, 6 22, 12 15 C 18 9, 25 12, 27 18 C 29 12, 36 9, 42 15 C 48 22, 44 32, 27 44 Z"],
  "sign-eye": ["M6 27 C 16 14, 38 14, 48 27 C 38 40, 16 40, 6 27 Z"],
};

function drawSprite() {
  if (document.getElementById("sign-sprite")) return;
  const sprite = svgEl("svg", { id: "sign-sprite", class: "sign-sprite", "aria-hidden": "true", focusable: "false" });
  for (const [id, paths] of Object.entries(SIGN_PATHS)) {
    const symbol = svgEl("symbol", { id, viewBox: "0 0 54 54" }, ...paths.map((d) => svgEl("path", { d })));
    if (id === "sign-sun") symbol.append(svgEl("circle", { cx: 27, cy: 27, r: 10 }));
    if (id === "sign-eye") symbol.append(svgEl("circle", { cx: 27, cy: 27, r: 6, fill: "currentColor", stroke: "none" }));
    sprite.append(symbol);
  }
  document.body.append(sprite);
}

// A corner's sign on its coloured tile. Decoration: the corner's name always sits next to it.
function signTile(corner) {
  drawSprite();
  return el(
    "span",
    { class: `sign-tile tile-${corner}` },
    svgEl("svg", { class: "sign", viewBox: "0 0 54 54", "aria-hidden": "true", focusable: "false" }, svgEl("use", { href: `#${SIGN_ID[corner]}` })),
  );
}

// The compass: north points down ("our north is the South"). Needle and axis swing on the start page.
function compass(small) {
  const box = small ? "0 0 72 72" : "0 0 72 96";
  const svg = svgEl(
    "svg",
    { class: small ? "compass compass-sm" : "compass", viewBox: box, "aria-hidden": "true", focusable: "false" },
    svgEl("circle", { class: "compass-ring", cx: 36, cy: 36, r: small ? 33 : 34.5 }),
    svgEl("line", { class: "compass-axis", x1: 36, y1: small ? 9 : 10, x2: 36, y2: small ? 44 : 50 }),
    svgEl("path", { class: "compass-needle", d: small ? "M23 44 H49 L36 64 Z" : "M27 50 H45 L36 64 Z" }),
  );
  return svg;
}

// Drawing units. The SVG scales to its container, so these are not pixels.
const HEX = {
  width: 340,
  height: 328,
  cx: 170,
  cy: 162,
  radius: 105,
  dot: 23,
  hit: 26,
  line: 16,
  rings: [25, 50, 75, 100],
};

// Where `value` (0 to 100) sits on corner number `index`: the first corner is
// at the top, the others follow clockwise.
function hexPoint(index, count, value) {
  const angle = -Math.PI / 2 + (index * 2 * Math.PI) / count;
  const distance = (HEX.radius * value) / 100;
  return {
    x: HEX.cx + distance * Math.cos(angle),
    y: HEX.cy + distance * Math.sin(angle),
  };
}

function hexPoints(values) {
  return values
    .map((value, index) => {
      const { x, y } = hexPoint(index, values.length, value);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

// Places a corner's label, which has room for a second line under it: the top
// and bottom ones are centred on their dot, the side ones run along the edge of
// the drawing, clear of the outline.
function hexLabelPosition({ x, y }) {
  const above = y < HEX.cy;
  if (Math.abs(x - HEX.cx) < 1) {
    return { x, y: above ? y - HEX.dot - 8 - HEX.line : y + HEX.dot + 18, anchor: "middle" };
  }
  return {
    x: x < HEX.cx ? 1 : HEX.width - 1,
    y: above ? y - HEX.dot - 12 : y + HEX.dot + 26,
    anchor: x < HEX.cx ? "start" : "end",
  };
}

// Draws the hexagon and returns the <svg>. Used by every page that shows one.
//   corners  corner ids in drawing order, normally data.corners
//   series   one shape per item: [{ scores: { community: 85, ... }, counts }].
//            Several items overlay; each gets its own colour and line style
//            from the .hex-series-N rules, in the order given. `counts` holds
//            each corner's "x of y".
//   options  label     accessible name of the drawing
//            onSelect  makes the corners buttons (click, tap, Enter, Space);
//                      called with the opened corner id, or null when the open
//                      corner is closed again
//            controls  id of the element onSelect fills
// "x of y" is written at each corner when there is a single series. The shape
// shows points / possible; a corner is never labelled with a bare percentage.
// With onSelect, svg.toggleCorner(id) does what a click on that corner does.
function drawHexagon(corners, series, options = {}) {
  const { label = "", onSelect = null, controls = "" } = options;
  const single = series.length === 1 ? series[0] : null;
  const svg = svgEl("svg", {
    class: series.length > 1 ? "hexagon hexagon-overlay" : "hexagon",
    viewBox: `0 0 ${HEX.width} ${HEX.height}`,
    role: "group",
    "aria-label": label,
  });

  for (const ring of HEX.rings) {
    svg.append(
      svgEl("polygon", { class: "hex-ring", points: hexPoints(corners.map(() => ring)) }),
    );
  }
  corners.forEach((corner, index) => {
    const end = hexPoint(index, corners.length, 100);
    svg.append(
      svgEl("line", { class: "hex-ring", x1: HEX.cx, y1: HEX.cy, x2: end.x, y2: end.y }),
    );
  });
  series.forEach((item, index) => {
    const shape = svgEl("polygon", {
      class: `hex-shape hex-series-${index % 4}`,
      points: hexPoints(corners.map((corner) => item.scores[corner])),
    });
    if (single) {
      shape.setAttribute("pathLength", "1");
      shape.setAttribute("data-anim", "");
      reveal(shape);
    }
    svg.append(shape);
  });

  let openCorner = null;
  const buttons = new Map();

  function toggle(corner) {
    openCorner = openCorner === corner ? null : corner;
    for (const [id, button] of buttons) {
      button.setAttribute("aria-expanded", String(id === openCorner));
    }
    onSelect(openCorner);
  }

  corners.forEach((corner, index) => {
    const point = hexPoint(index, corners.length, 100);
    const place = hexLabelPosition(point);
    drawSprite();
    const group = svgEl(
      "g",
      { class: `hex-corner hex-fill-${corner}` },
      svgEl("circle", { class: "hex-hit", cx: point.x, cy: point.y, r: HEX.hit }),
      svgEl("rect", { class: "hex-focus", x: point.x - 25, y: point.y - 25, width: 50, height: 50 }),
      svgEl("rect", { class: "hex-tile", x: point.x - 19, y: point.y - 19, width: 38, height: 38 }),
      svgEl("use", { class: "hex-sign", href: `#${SIGN_ID[corner]}`, x: point.x - 14, y: point.y - 14, width: 28, height: 28 }),
      svgEl(
        "text",
        { class: "hex-label", x: place.x, y: place.y, "text-anchor": place.anchor },
        cornerLabel(corner),
      ),
    );
    if (single) {
      group.append(
        svgEl(
          "text",
          { class: "hex-count", x: place.x, y: place.y + HEX.line, "text-anchor": place.anchor },
          single.counts[corner],
        ),
      );
    }
    if (onSelect) {
      const score = single ? `: ${single.counts[corner]} concepts` : "";
      group.setAttribute("role", "button");
      group.setAttribute("tabindex", "0");
      group.setAttribute("aria-expanded", "false");
      group.setAttribute("aria-label", `${cornerLabel(corner)}${score}. Show what was counted`);
      if (controls) group.setAttribute("aria-controls", controls);
      group.addEventListener("click", () => toggle(corner));
      group.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        toggle(corner);
      });
      buttons.set(corner, group);
    }
    svg.append(group);
  });

  svg.toggleCorner = toggle;
  return svg;
}

/* Language profile parts */

const NOT_YET_REVIEWED = "not yet reviewed";

// "Reviewed 5 Nov 2026" or "not yet reviewed".
function reviewText(language) {
  if (!language.reviewed) return NOT_YET_REVIEWED;
  const date = new Date(`${language.reviewed_on}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  return `Reviewed ${date}`;
}

// "3 everyday, 1 regional, 2 not found": a corner's statuses in the build's order.
function statusBreakdown(statuses) {
  return Object.entries(statuses)
    .map(([status, count]) => `${count} ${STATUS_LABELS[status] || status}`)
    .join(", ");
}

// True if a data field has something to show.
function filled(value) {
  return typeof value === "string" && value.trim() !== "";
}

// Low confidence, or an entry the review could not check.
function isLowConfidence(entry) {
  return entry.confidence === "low" || entry.breakdown === "needs-checking";
}

function needsCheckingLabel() {
  return el("span", { class: "needs-checking" }, "needs checking");
}

// The label as a list, ready to spread into el(): empty for most entries.
function checkingLabels(entry) {
  return isLowConfidence(entry) ? [needsCheckingLabel()] : [];
}

function badge(text) {
  return el("span", { class: "status-badge" }, text);
}

function loadedWarning() {
  return el("span", { class: "loaded-warning" }, "Warning: loaded word");
}

// Puts a space before each label, ready to spread after a word.
function spaced(labels) {
  return labels.flatMap((label) => [" ", label]);
}

// What an entry's status and role say, as badges. "Not found" and "needs
// checking" have their own labels, so they get no badge here.
function entryBadges(entry) {
  const labels = [];
  if (!["none", "needs-checking"].includes(entry.breakdown)) {
    labels.push(badge(STATUS_LABELS[entry.breakdown] || entry.breakdown));
  }
  if (filled(entry.variety)) labels.push(badge(entry.variety));
  if (entry.scoring === "home") labels.push(badge("home concept, not counted"));
  if (entry.scoring === "rivalry") labels.push(badge("rivalry word, not counted"));
  if (entry.status === "loaded") labels.push(loadedWarning());
  return spaced(labels);
}

function entryClass(base, entry) {
  return isLowConfidence(entry) ? `${base} low-confidence` : base;
}

// The word or phrase, marked with its language for screen readers and fonts.
function wordText(language, entry) {
  return el("span", { class: "word", lang: language.code }, entry.text);
}

// The stand-in for a word when nothing was found for a concept.
function notFoundText(entry) {
  return el("span", { class: "not-found" }, formLabel(entry.form));
}

// A source as text, with any web address in it turned into a link. Punctuation
// right after an address stays outside the link.
function sourceNodes(source) {
  return source
    .split(/(https?:\/\/\S*[^\s.,;:)\]"'])/)
    .map((part, index) => (index % 2 ? el("a", { href: part }, part) : part));
}

// A <dt> and <dd> pair, or nothing at all if the value is empty.
function cardField(label, ...value) {
  const empty = value.every((part) => typeof part !== "object" && !filled(part));
  return empty ? [] : [el("dt", {}, label), el("dd", {}, ...value)];
}

function audioField(entry) {
  if (!filled(entry.audio)) return [];
  const player = el("audio", {
    controls: "",
    preload: "none",
    src: new URL(entry.audio, BASE).href,
    "aria-label": `Listen to ${entry.text}`,
  });
  return cardField("Audio", player);
}

function exampleField(language, entry) {
  if (!filled(entry.example)) return [];
  return cardField("Example", el("span", { lang: language.code }, entry.example));
}

// The details of an entry, shared by the word cards and the concept page.
// The link to a word biography, for the entries and items that have one.
function biographyLink(language, id) {
  return el("a", { href: pageUrl("biography.html", { lang: language.code, id }) }, "Read the word biography");
}

function biographyField(language, id) {
  return filled(id) && Object.hasOwn(language.biographies || {}, id)
    ? cardField("History", biographyLink(language, id))
    : [];
}

// What an entry adds to its language's score, in words.
function countsText(entry) {
  if (entry.scoring === "home") return "Shown, not counted in this language's own score";
  if (entry.scoring === "rivalry") return "Shown, counted in no corner";
  return `${entry.points} of 1 point`;
}

// Another way to say something, with its labels, what it falls short of, and its source.
function alternativeRow(language, alternative) {
  const { text, status, naming, variety, note, source } = alternative;
  const shown = status && status !== "unreviewed" ? STATUS_LABELS[status] : NAMING_LABELS[naming];
  const labels = [...new Set([shown, variety].filter(filled))].map(badge);
  if (status === "loaded") labels.push(loadedWarning());
  const unchecked = source === "unverified" || (filled(note) && note.startsWith("Needs checking"));
  if (unchecked) labels.push(needsCheckingLabel());
  return el(
    "li",
    {},
    el("p", {}, el("span", { class: "word", lang: language.code }, text), ...spaced(labels)),
    ...(filled(note) ? [el("p", {}, note)] : []),
    ...(source === "unverified" ? [] : [el("p", { class: "where-source" }, "Source: ", ...sourceNodes(source))]),
  );
}

function alternativeList(language, alternatives) {
  return el(
    "ul",
    { class: "alternative-list" },
    ...alternatives.map((alternative) => alternativeRow(language, alternative)),
  );
}

function alternativesField(language, entry) {
  const alternatives = entry.alternatives || [];
  return alternatives.length
    ? cardField("Other ways to say it", alternativeList(language, alternatives))
    : [];
}

function entryDetails(language, entry) {
  return el(
    "dl",
    {},
    ...cardField("Literally", entry.literal),
    ...exampleField(language, entry),
    ...cardField("Practice", entry.practice),
    ...cardField("Note", entry.note || ""),
    ...alternativesField(language, entry),
    ...audioField(entry),
    ...cardField("Counts", countsText(entry)),
    ...cardField("Dictionary", entry.dictionary || ""),
    ...cardField("Source", ...sourceNodes(entry.source || "")),
    ...cardField("Confidence", entry.confidence),
    ...biographyField(language, entry.biography),
  );
}

/* Sharing word cards */

// The stable address of a card. A language page finds its card by concept, a
// concept page by language, so both keep working as entries are edited.
function wordCardUrl(language, entry) {
  return pageUrl("language.html", { code: language.code, word: entry.concept });
}

function entryCardUrl(language, entry) {
  return pageUrl("concept.html", { id: entry.concept, lang: language.code });
}

// Everything the share text and the image say about an entry. NFC keeps each
// Vietnamese letter a single character, so a fallback font can't split a letter
// from its marks. An entry with no literal gloss shows the concept's meaning,
// labelled as such: most entries have no gloss, and none is ever made up.
function shareInfo(data, language, entry) {
  const meaning = findConcept(data, entry.concept).meaning;
  const gloss = filled(entry.literal) ? `Literally: ${entry.literal}` : `Meaning: ${meaning}`;
  return {
    word: entry.text.normalize("NFC"),
    gloss: gloss.normalize("NFC"),
    meaning,
    code: language.code,
    language: language.language,
    needsChecking: isLowConfidence(entry),
    filename: `languages-${language.code}-${entry.concept}.png`,
  };
}

function shareText(info, form) {
  const checking = info.needsChecking ? " (needs checking)" : "";
  if (form === "none") {
    return `${info.meaning} In ${info.language}: not found in the references checked${checking}.`;
  }
  return `${info.word} (${info.language})${checking}. ${info.gloss}`;
}

// Tells the reader what happened. `parts` are text or elements.
function setCardStatus(status, ...parts) {
  status.replaceChildren(...parts);
}

// The system share sheet where there is one, otherwise the clipboard. If both
// are unavailable (plain http, for instance), the link is shown to copy by hand.
async function shareCard(url, title, text, status) {
  setCardStatus(status);
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url });
      return;
    } catch (error) {
      if (error.name === "AbortError") return; // closed by the reader
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    setCardStatus(status, "Link copied.");
  } catch {
    setCardStatus(status, "Copy this link: ", el("a", { href: url }, url));
  }
}

// The image has fixed light colours, so it looks the same whatever the reader's
// theme. Only installed fonts are used, and the browser fills in any letter a
// font doesn't have. Noto Serif and Times New Roman come first here because they
// cover Vietnamese in full, so a word stays in one typeface.
const IMAGE = {
  width: 1200,
  height: 630,
  margin: 80,
  frame: 28,
  lineHeight: 1.4,
  baseline: 1.05, // from the top of a line, leaving room for stacked marks
  serif: 'Literata, "Noto Serif Devanagari", "Noto Naskh Arabic", "Noto Sans Canadian Aboriginal", "Noto Sans", Georgia, serif',
  sans: '"Noto Sans", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  background: "#f1ede3",
  text: "#151515",
  quiet: "#4c4a44",
  line: "#151515",
  accent: "#1e3f73",
  signal: "#a63d2a",
};

function imageFont(weight, size, family) {
  return `${weight} ${size}px ${family}`;
}

function fitsWidth(ctx, text, width) {
  return ctx.measureText(text).width <= width;
}

// Breaks a word too wide for a line. Marks stay with their letter.
function splitWord(ctx, word, width) {
  const pieces = [];
  let piece = "";
  for (const letter of word.match(/\p{M}*\P{M}\p{M}*/gu) || [word]) {
    if (piece && !fitsWidth(ctx, piece + letter, width)) {
      pieces.push(piece);
      piece = "";
    }
    piece += letter;
  }
  return [...pieces, piece];
}

// Wraps text at its spaces, in the context's current font.
function wrapText(ctx, text, width) {
  const lines = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const longer = line ? `${line} ${word}` : word;
    if (fitsWidth(ctx, longer, width)) {
      line = longer;
      continue;
    }
    if (line) lines.push(line);
    const pieces = splitWord(ctx, word, width);
    line = pieces.pop();
    lines.push(...pieces);
  }
  if (line) lines.push(line);
  return lines;
}

// The largest size from `size` down to `minSize` at which the text fits the box
// without breaking a word. Text too long even at `minSize` is cut with an ellipsis.
function fitText(ctx, text, { weight, family, size, minSize, width, height }) {
  const words = text.split(/\s+/);
  for (let current = size; ; current -= 2) {
    ctx.font = imageFont(weight, current, family);
    const lines = wrapText(ctx, text, width);
    const lineHeight = Math.ceil(current * IMAGE.lineHeight);
    const fits =
      lines.length * lineHeight <= height && words.every((word) => fitsWidth(ctx, word, width));
    if (fits) return { font: ctx.font, size: current, lines, lineHeight };
    if (current <= minSize) {
      const room = Math.max(1, Math.floor(height / lineHeight));
      const shown = lines.slice(0, room);
      if (lines.length > room) shown[room - 1] = `${shown[room - 1].replace(/\P{M}\p{M}*$/u, "")}…`;
      return { font: ctx.font, size: current, lines: shown, lineHeight };
    }
  }
}

function drawLines(ctx, block, x, top) {
  ctx.font = block.font;
  block.lines.forEach((line, index) => {
    ctx.fillText(line, x, top + index * block.lineHeight + block.size * IMAGE.baseline);
  });
}

// The "needs checking" label, right-aligned, on the line at `baseline`.
function drawCheckingLabel(ctx, right, baseline) {
  const label = "needs checking";
  const size = 30;
  const height = 48;
  ctx.font = imageFont(600, size, IMAGE.sans);
  const textWidth = ctx.measureText(label).width;
  const middle = baseline - size * 0.35;
  const start = right - textWidth - 14;

  // A dashed rectangle, as on the page: dashed means needs checking.
  ctx.strokeStyle = IMAGE.text;
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 6]);
  ctx.strokeRect(start - 14, middle - height / 2, right - start + 14, height);
  ctx.setLineDash([]);

  ctx.fillStyle = IMAGE.text;
  ctx.fillText(label, start, baseline);
}

// Draws the card onto `canvas`. Low-confidence entries get the dashed outline
// they have on the page as well as the label.
function drawWordImage(canvas, info) {
  const { width, height, margin, frame } = IMAGE;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  const textWidth = width - margin * 2;
  const headerBaseline = 124;
  const footerBaseline = height - 72;

  ctx.fillStyle = IMAGE.background;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = IMAGE.line;
  ctx.lineWidth = 4;
  ctx.setLineDash(info.needsChecking ? [16, 10] : []);
  ctx.strokeRect(frame, frame, width - frame * 2, height - frame * 2);
  ctx.setLineDash([]);

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = IMAGE.accent;
  ctx.font = imageFont(600, 36, IMAGE.sans);
  ctx.fillText(info.language, margin, headerBaseline);
  if (info.needsChecking) drawCheckingLabel(ctx, width - margin, headerBaseline);

  // The word and the gloss share the room left, centred in it. The gloss is
  // measured first, since the word can shrink further.
  const top = headerBaseline + 28;
  const room = footerBaseline - 48 - top;
  const gap = 12;
  const gloss = fitText(ctx, info.gloss, {
    weight: 400,
    family: IMAGE.sans,
    size: 36,
    minSize: 26,
    width: textWidth,
    height: 160,
  });
  const glossHeight = gloss.lines.length * gloss.lineHeight;
  const word = fitText(ctx, info.word, {
    weight: 600,
    family: IMAGE.serif,
    size: 112,
    minSize: 40,
    width: textWidth,
    height: room - glossHeight - gap,
  });
  const wordHeight = word.lines.length * word.lineHeight;
  const wordTop = top + (room - wordHeight - gap - glossHeight) / 2;

  ctx.fillStyle = IMAGE.text;
  ctx.lang = info.code; // lets a font pick its letter forms for this language
  drawLines(ctx, word, margin, wordTop);
  ctx.lang = "en";
  ctx.fillStyle = IMAGE.quiet;
  drawLines(ctx, gloss, margin, wordTop + wordHeight + gap);

  ctx.fillStyle = IMAGE.text;
  ctx.font = imageFont(600, 32, IMAGE.serif);
  ctx.fillText("Languages", margin, footerBaseline);
  const nameWidth = ctx.measureText("Languages").width;
  ctx.fillStyle = IMAGE.quiet;
  ctx.font = imageFont(400, 28, IMAGE.sans);
  ctx.fillText("· Cooperation Atlas", margin + nameWidth + 14, footerBaseline);
  drawCompass(ctx, width - margin - 28, footerBaseline - 30);
}

// The compass on the share image: ring, axis and needle pointing down.
function drawCompass(ctx, x, y) {
  ctx.strokeStyle = IMAGE.text;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(x + 14, y + 14, 26, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + 14, y - 4);
  ctx.lineTo(x + 14, y + 22);
  ctx.stroke();
  ctx.fillStyle = IMAGE.signal;
  ctx.beginPath();
  ctx.moveTo(x + 4, y + 22);
  ctx.lineTo(x + 24, y + 22);
  ctx.lineTo(x + 14, y + 38);
  ctx.closePath();
  ctx.fill();
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = el("a", { href: url, download: filename });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function downloadWordImage(info, status) {
  setCardStatus(status);
  try {
    // Canvas text only uses fonts that are already loaded, so ask for the ones this card needs first.
    if (document.fonts) {
      await Promise.all([
        document.fonts.load("600 40px Literata", info.word),
        document.fonts.load("400 30px 'Noto Sans'", info.gloss || "Languages"),
        document.fonts.load("600 30px 'Noto Sans'", info.language),
      ]);
    }
    const canvas = document.createElement("canvas");
    drawWordImage(canvas, info);
    canvas.toBlob((blob) => {
      if (blob) downloadBlob(blob, info.filename);
      else setCardStatus(status, "The image could not be made in this browser.");
    }, "image/png");
  } catch (error) {
    console.error(error);
    setCardStatus(status, "The image could not be made in this browser.");
  }
}

function cardButton(label, accessibleName, onClick) {
  const button = el(
    "button",
    { type: "button", class: "card-action", "aria-label": accessibleName },
    label,
  );
  button.addEventListener("click", onClick);
  return button;
}

// The share button, and the image button for entries that have a word to draw.
function cardActions(data, language, entry, url) {
  const info = shareInfo(data, language, entry);
  const hasWord = entry.form !== "none";
  const name = hasWord ? info.word : `the ${language.language} entry`;
  const title = hasWord ? `${info.word} · Languages` : `${info.meaning} · Languages`;
  const status = el("p", { class: "card-status", role: "status" });

  const buttons = [
    cardButton("Share", `Share ${name}`, () =>
      shareCard(url, title, shareText(info, entry.form), status),
    ),
  ];
  if (hasWord) {
    buttons.push(
      cardButton("Download image", `Download image of ${name}`, () =>
        downloadWordImage(info, status),
      ),
    );
  }
  return [el("div", { class: "card-actions" }, ...buttons), status];
}

// Goes to the card a shared link points to. The page is built by script, so
// this runs after it is drawn. Focus moves there for keyboard and screen reader
// users. If the card isn't on the page, a note under the title says so.
function openSharedCard(id, title) {
  const card = document.getElementById(id);
  if (!card) {
    title.after(el("p", { role: "status" }, "This link points to a card that isn't on this page."));
    return;
  }
  card.classList.add("card-highlight");
  card.setAttribute("tabindex", "-1");
  card.focus({ preventScroll: true });
  card.scrollIntoView({ block: "start" });
}

function wordCard(data, language, entry) {
  return el(
    "article",
    { class: entryClass("word-card", entry), id: `word-${entry.concept}` },
    el(
      "p",
      { class: "word-card-title" },
      wordText(language, entry),
      " ",
      el("span", { class: "form-tag" }, formLabel(entry.form)),
      ...entryBadges(entry),
      ...checkingLabels(entry),
    ),
    el("p", { class: "word-card-meaning" }, conceptLink(data, entry.concept)),
    entryDetails(language, entry),
    ...cardActions(data, language, entry, wordCardUrl(language, entry)),
  );
}

// Word cards, one group per corner. Concepts with nothing found have no word
// to show, so they appear in the corner details instead.
function wordCardSections(data, language) {
  return data.corners.flatMap((corner) => {
    const { counted, home } = language.corners[corner];
    const entries = [...counted, ...home]
      .map((id) => findEntry(language, id))
      .filter((entry) => entry.form !== "none");
    if (!entries.length) return [];
    return [
      el("h3", {}, cornerLabel(corner)),
      el(
        "div",
        { class: "word-cards" },
        ...entries.map((entry) => wordCard(data, language, entry)),
      ),
    ];
  });
}

// What a row of a corner's details says about the points.
function pointsText(entry) {
  if (entry.scoring === "home") return "not counted";
  return `${formLabel(entry.form)}: ${entry.points} of 1 point`;
}

// One line of a corner's details: the concept and how it counted.
function countedRow(data, language, id) {
  const entry = findEntry(language, id);
  const found =
    entry.form === "none"
      ? [
          notFoundText(entry),
          ...(entry.source === "unverified" ? [] : [". Source: ", ...sourceNodes(entry.source)]),
        ]
      : [wordText(language, entry)];
  return el(
    "li",
    { class: entryClass("counted-row", entry) },
    el("p", { class: "counted-word" }, ...found, ...entryBadges(entry), ...checkingLabels(entry)),
    el("p", { class: "counted-meaning" }, conceptLink(data, id)),
    el("p", { class: "counted-points" }, pointsText(entry)),
  );
}

const REVIEWED_RULE =
  "An everyday or legal word counts 1. A phrase, a partial match, or a regional, historical, learned, specialist, loaded, borrowed or new word counts 0.5. Nothing found, a generic match or an unchecked entry counts 0. Home concepts are shown but not counted, and rivalry words count in no corner.";
const NOT_REVIEWED_RULE =
  "This language is not yet reviewed, so each concept keeps the old points: word 1, phrase 0.5, none 0. Confidence does not change the score. Home concepts are shown but not counted, and rivalry words count in no corner.";

function renderCornerDetail(detail, data, language, corner) {
  const status = detail.querySelector(".corner-status");
  const body = detail.querySelector(".corner-body");
  if (!corner) {
    status.textContent = "Choose a corner to see which concepts were counted for it.";
    body.replaceChildren();
    return;
  }
  const { summary, statuses, points, possible, counted, home } = language.corners[corner];
  status.textContent = `${cornerLabel(corner)}: ${summary} (${statusBreakdown(statuses)}). ${points} of ${possible} points.`;
  body.replaceChildren(
    el("p", { class: "quiet" }, language.reviewed ? REVIEWED_RULE : NOT_REVIEWED_RULE),
    el(
      "ul",
      { class: "counted-list" },
      ...[...counted, ...home].map((id) => countedRow(data, language, id)),
    ),
  );
}

// A language's scores in the shape drawHexagon wants: { community: 85, ... }.
function languageScores(data, language) {
  const scores = {};
  for (const corner of data.corners) scores[corner] = language.corners[corner].score;
  return scores;
}

// Each corner's "x of y", next to the scores for drawHexagon.
function languageCounts(data, language) {
  const counts = {};
  for (const corner of data.corners) {
    const { named, possible } = language.corners[corner];
    counts[corner] = `${named} of ${possible}`;
  }
  return counts;
}

function languageSeries(data, language) {
  return { scores: languageScores(data, language), counts: languageCounts(data, language) };
}

const SCORE_NOTE =
  "The shape shows points out of the concepts counted. It shows how far the references checked cover a corner, not what the language is worth.";

// Only German has these sections' wording so far.
const HEXAGON_TITLES = {
  de: "How German names cooperation",
};

// One button per corner: "x of y concepts" and the status breakdown.
function cornerButton(language, corner, onClick) {
  const { summary, statuses, home } = language.corners[corner];
  const button = el(
    "button",
    { type: "button", class: "corner-button", "aria-expanded": "false", "aria-controls": "corner-detail" },
    signTile(corner),
    el("span", {}, el("span", { class: "corner-name" }, cornerLabel(corner)), el("span", { class: "corner-count" }, summary)),
    el("span", { class: "corner-breakdown" }, statusBreakdown(statuses)),
    ...(home.length
      ? [el("span", { class: "corner-breakdown" }, `Plus ${home.length} home ${home.length === 1 ? "concept" : "concepts"}, not counted`)]
      : []),
  );
  button.addEventListener("click", () => onClick(corner));
  return button;
}

function scoreSection(data, language) {
  const detail = el(
    "div",
    { class: "corner-detail", id: "corner-detail" },
    el("p", { class: "corner-status", role: "status" }),
    el("div", { class: "corner-body" }),
  );
  renderCornerDetail(detail, data, language, null);

  const buttons = new Map();
  const hexagon = drawHexagon(data.corners, [languageSeries(data, language)], {
    label: `Concepts named by ${language.language}, one count per corner`,
    controls: "corner-detail",
    onSelect: (open) => {
      for (const [corner, button] of buttons) {
        button.setAttribute("aria-expanded", String(corner === open));
      }
      renderCornerDetail(detail, data, language, open);
    },
  });
  for (const corner of data.corners) {
    buttons.set(corner, cornerButton(language, corner, hexagon.toggleCorner));
  }

  return el(
    "section",
    {},
    el("h2", {}, HEXAGON_TITLES[language.code] || "Scores"),
    el(
      "div",
      { class: "profile-scores" },
      el("div", {}, hexagon, el("p", { class: "quiet" }, SCORE_NOTE)),
      el(
        "div",
        {},
        el("ul", { class: "corner-list" }, ...[...buttons.values()].map((button) => el("li", {}, button))),
        detail,
      ),
    ),
  );
}

// One line of the gaps list: the concept, and what this language has for it.
function gapRow(data, language, id) {
  const entry = findEntry(language, id);
  const found = entry.form === "none" ? notFoundText(entry) : wordText(language, entry);
  return el(
    "li",
    { class: entryClass("concept-row", entry) },
    el("p", { class: "counted-meaning" }, conceptLink(data, id)),
    el("p", { class: "counted-word" }, found, ...checkingLabels(entry)),
  );
}

// Why a gap's workarounds fall short. Entries without their own note get the
// plain reason their form gives.
function gapReason(entry) {
  if (filled(entry.gap_note)) return entry.gap_note;
  if (filled(entry.note)) return entry.note;
  return entry.form === "none" ? "Not found in the references checked." : "A phrase, not a word of its own.";
}

// The entry's own form comes first: it is a workaround too.
function gapWorkarounds(entry) {
  const own = entry.form === "none"
    ? []
    : [{ text: entry.text, status: entry.breakdown, naming: entry.naming, variety: entry.variety, source: entry.source }];
  return [...own, ...(entry.alternatives || [])];
}

// A gap in a reviewed language: what has no plain word, then how speakers get
// around it and why that falls short.
function gapCard(data, language, id) {
  const entry = findEntry(language, id);
  const concept = findConcept(data, id);
  const workarounds = gapWorkarounds(entry);
  return el(
    "article",
    { class: entryClass("word-card gap-card", entry), id: `gap-${id}` },
    el("h3", { class: "gap-title" }, formDot("none"), "No positive everyday word for ", concept.short || concept.meaning, ...checkingLabels(entry)),
    el("p", { class: "word-card-meaning" }, conceptLink(data, id)),
    el("p", {}, gapReason(entry)),
    ...(workarounds.length
      ? [el("p", { class: "gap-subhead" }, "Workarounds"), alternativeList(language, workarounds)]
      : []),
    ...(entry.form === "none" && entry.source !== "unverified"
      ? [el("p", { class: "where-source" }, "Source: ", ...sourceNodes(entry.source))]
      : []),
  );
}

function gapsSection(data, language) {
  if (!language.reviewed) {
    return [
      el("h2", {}, "Gaps"),
      el(
        "p",
        { class: "quiet" },
        "Concepts where this language has a phrase, or nothing was found in the references checked, while at least one other language here has a word. The list changes as languages are added.",
      ),
      conceptList(language.gaps.map((id) => gapRow(data, language, id))),
    ];
  }
  return [
    el("h2", {}, "Gaps"),
    el(
      "p",
      { class: "quiet" },
      "Each card names a concept that has no plain word in the references checked, then what speakers use instead. Most of these concepts have a word in another language here, so the list changes as languages are added. A gap describes the references, not what speakers can say or do.",
    ),
    el("div", { class: "word-cards" }, ...language.gaps.map((id) => gapCard(data, language, id))),
  ];
}

// One line of the gives list: the word, and the concept it holds.
function giveRow(data, language, id) {
  const entry = findEntry(language, id);
  return el(
    "li",
    { class: entryClass("concept-row", entry) },
    el(
      "p",
      { class: "counted-word" },
      wordText(language, entry),
      ...entryBadges(entry),
      ...checkingLabels(entry),
    ),
    el("p", { class: "counted-meaning" }, conceptLink(data, id)),
  );
}

// A word from where-it-lives, in short, for the Gives section.
function giveWordRow(language, item) {
  return el(
    "li",
    { class: "concept-row" },
    el(
      "p",
      { class: "counted-word" },
      el("span", { class: "word", lang: language.code }, item.word),
      ...spaced(whereBadges(item)),
    ),
    el("p", { class: "counted-meaning" }, item.gloss),
  );
}

function givesSection(data, language) {
  const groups = (language.where_it_lives && language.where_it_lives.gives) || [];
  return [
    el("h2", {}, "Gives"),
    el(
      "p",
      { class: "quiet" },
      "Concepts this language holds in a word, and at most one other language here does too.",
    ),
    conceptList(language.gives.map((id) => giveRow(data, language, id))),
    ...groups.flatMap((group) => [
      el("h3", {}, group.title),
      conceptList(group.items.map((item) => giveWordRow(language, item))),
    ]),
    ...(groups.length
      ? [
          el(
            "p",
            { class: "quiet" },
            "These words are not scored. Their sources are under ",
            el("a", { href: "#where-it-lives" }, "Where German cooperation lives"),
            ".",
          ),
        ]
      : []),
  ];
}

// Rivalry concepts count in no corner, so they get their own list.
function rivalrySection(data, language) {
  const entries = language.rivalry.map((id) => findEntry(language, id));
  const words = entries.filter((entry) => entry.form !== "none");
  const notFound = entries.filter((entry) => entry.form === "none");
  return [
    el("h2", {}, "Rivalry words"),
    el("p", { class: "quiet" }, "Words for rivalry and envy. They are shown here and count in no corner."),
    ...(words.length
      ? [el("div", { class: "word-cards" }, ...words.map((entry) => wordCard(data, language, entry)))]
      : []),
    ...(notFound.length
      ? [conceptList(notFound.map((entry) => gapRow(data, language, entry.concept)))]
      : []),
  ];
}

// An item's labels. Here `unreviewed` means that neither dictionary has an entry.
function whereBadges(item) {
  const status = item.status === "unreviewed" ? "no dictionary entry" : STATUS_LABELS[item.status];
  return [
    badge(status),
    badge(item.variety),
    ...(item.status === "loaded" ? [loadedWarning()] : []),
  ];
}

// One word of the "where cooperation lives" section. These are not scored.
function whereItem(language, item) {
  const unverified = item.source === "unverified";
  return el(
    "article",
    { class: unverified ? "word-card low-confidence" : "word-card" },
    el(
      "p",
      { class: "word-card-title" },
      el("span", { class: "word", lang: language.code }, item.word),
      ...spaced(whereBadges(item)),
      ...(unverified ? [needsCheckingLabel()] : []),
    ),
    el("p", { class: "word-card-meaning" }, item.gloss),
    ...(filled(item.figure) ? [el("p", { class: "where-figure" }, item.figure)] : []),
    ...(filled(item.note) ? [el("p", { class: "quiet" }, item.note)] : []),
    ...(unverified ? [] : [el("p", { class: "where-source" }, "Source: ", ...sourceNodes(item.source))]),
    ...(filled(item.biography) && Object.hasOwn(language.biographies || {}, item.biography)
      ? [el("p", { class: "where-source" }, biographyLink(language, item.biography))]
      : []),
  );
}

// Where cooperation lives in the language, layer by layer. Only German has this so far.
function whereItLivesSection(language) {
  const where = language.where_it_lives;
  if (!where) return [];
  return [
    el("h2", { id: "where-it-lives" }, "Where German cooperation lives"),
    el("p", { class: "quiet" }, where.intro),
    ...where.layers.flatMap((layer) => [
      el("h3", {}, layer.title),
      el("p", { class: "quiet" }, layer.summary),
      el("div", { class: "word-cards" }, ...layer.items.map((item) => whereItem(language, item))),
    ]),
  ];
}

// A link to each word biography, with what the word means and where it stands today.
function biographyCard(language, biography) {
  const { status } = biography.today;
  return el(
    "article",
    { class: "word-card" },
    el(
      "p",
      { class: "word-card-title" },
      el(
        "a",
        { class: "word", lang: language.code, href: pageUrl("biography.html", { lang: language.code, id: biography.id }) },
        biography.headword,
      ),
      ...spaced([
        badge(STATUS_LABELS[status] || status),
        ...(status === "loaded" ? [loadedWarning()] : []),
      ]),
    ),
    el("p", { class: "word-card-meaning" }, biography.gloss),
  );
}

function biographiesSection(language) {
  const biographies = Object.values(language.biographies || {});
  if (!biographies.length) return [];
  return [
    el("h2", { id: "word-biographies" }, "Word biographies"),
    el(
      "p",
      { class: "quiet" },
      "Where each word came from, what happened to it, and how it stands today. Biographies are not scored.",
    ),
    el("div", { class: "word-cards" }, ...biographies.map((item) => biographyCard(language, item))),
  ];
}

const CONDITION_LABELS = {
  dormant: "dormant",
  regional: "regional",
  tainted: "tainted",
};

function reclaimableSources(item) {
  return el(
    "ul",
    { class: "biography-sources" },
    ...item.sources.map((source) => {
      const how = source.via === "checked" ? `read on ${source.checked}` : `from ${source.via}`;
      return el("li", {}, el("a", { href: source.url, rel: "noopener" }, source.title), ` (${how})`);
    }),
  );
}

function reclaimableCard(language, item) {
  return el(
    "article",
    { class: "word-card", id: `reclaimable-${item.id}` },
    el(
      "p",
      { class: "word-card-title" },
      el("span", { class: "word", lang: language.code }, item.word),
      ...spaced([
        badge(CONDITION_LABELS[item.condition] || item.condition),
        badge(STATUS_LABELS[item.status] || item.status),
        badge(item.variety),
        ...(item.status === "loaded" ? [loadedWarning()] : []),
      ]),
    ),
    el("p", { class: "word-card-meaning" }, item.gloss),
    el(
      "dl",
      {},
      ...cardField("Why it is held back", item.why),
      ...cardField("Who is reviving it", item.reviving),
      ...cardField("The practice", item.practice),
      ...cardField("Note", item.note || ""),
      ...cardField("Confidence", item.confidence),
      ...biographyField(language, item.biography),
      ...cardField("Sources", reclaimableSources(item)),
    ),
  );
}

function reclaimableSection(language) {
  const reclaimable = language.reclaimable;
  if (!reclaimable) return [];
  return [
    el("h2", { id: "reclaimable-words" }, "Reclaimable words"),
    el("p", { class: "quiet" }, reclaimable.intro),
    el("div", { class: "word-cards" }, ...reclaimable.items.map((item) => reclaimableCard(language, item))),
  ];
}

/* Word biography page */

const CONFIDENCE_NOTES = {
  high: "Confidence: high. The main facts come from dictionaries, laws or other sources we read.",
  medium: "Confidence: medium. Parts of this history rest on few sources.",
  low: "Low confidence: this biography rests on few sources, so treat it as a first sketch that needs checking.",
};

// A source link. `unverified` stays plain text with the needs-checking label.
function biographySource(biography, url) {
  if (url === "unverified") return needsCheckingLabel();
  const source = biography.sources.find((item) => item.url === url);
  return el("a", { href: url, rel: "noopener" }, source ? source.title : url);
}

function biographySourceLine(biography, url) {
  return el("p", { class: "where-source" }, "Source: ", biographySource(biography, url));
}

function confidenceNote(biography) {
  const level = biography.confidence;
  return el(
    "div",
    { class: `biography-confidence biography-confidence-${level}` },
    el("p", {}, CONFIDENCE_NOTES[level]),
    ...(filled(biography.confidence_note) ? [el("p", {}, biography.confidence_note)] : []),
  );
}

function biographySense(language, biography, sense) {
  return el(
    "article",
    { class: "word-card" },
    el(
      "p",
      { class: "word-card-title" },
      el("span", { class: "word", lang: language.code }, sense.word),
      " ",
      el("span", { class: "form-tag", lang: language.code }, sense.label),
    ),
    el("p", { class: "word-card-meaning" }, sense.text),
    ...(filled(sense.date) ? [el("p", { class: "quiet" }, `First recorded: ${sense.date}`)] : []),
    el("p", { class: "where-source" }, `Dictionary: ${sense.dictionary}`),
    biographySourceLine(biography, sense.source),
  );
}

function biographyTimeline(biography) {
  return el(
    "ol",
    { class: "biography-timeline" },
    ...biography.timeline.map((item) =>
      el(
        "li",
        {},
        el("p", { class: "biography-date" }, item.date),
        el("p", {}, item.event),
        biographySourceLine(biography, item.source),
      ),
    ),
  );
}

function biographyNotes(biography, items, heading) {
  return el(
    "ul",
    { class: "biography-notes" },
    ...items.map((item) =>
      el("li", {}, heading(item), el("p", {}, item.note), biographySourceLine(biography, item.source)),
    ),
  );
}

function biographySources(biography) {
  return el(
    "ul",
    { class: "biography-sources" },
    ...biography.sources.map((source) => {
      const how = source.via === "checked" ? `read on ${source.checked}` : `from ${source.via}`;
      return el("li", {}, el("a", { href: source.url, rel: "noopener" }, source.title), ` (${how})`);
    }),
  );
}

function biographyPage(language, biography) {
  const { today } = biography;
  return [
    el("p", { class: "lead" }, biography.gloss),
    confidenceNote(biography),
    el("h2", {}, "Senses"),
    el("div", { class: "word-cards" }, ...biography.senses.map((s) => biographySense(language, biography, s))),
    el("h2", {}, "Timeline"),
    biographyTimeline(biography),
    el("h2", {}, "Political life"),
    biographyNotes(biography, biography.political_life, (item) =>
      el("p", { class: "biography-date" }, item.value),
    ),
    el("h2", {}, "Today"),
    el(
      "p",
      {},
      badge(STATUS_LABELS[today.status] || today.status),
      ...spaced(today.status === "loaded" ? [loadedWarning()] : []),
    ),
    el("p", {}, today.frequency),
    el("p", {}, today.note),
    el("h2", {}, "Related words and workarounds"),
    biographyNotes(biography, biography.related, (item) =>
      el("p", { class: "word", lang: language.code }, item.word),
    ),
    el("h2", {}, "Sources"),
    biographySources(biography),
    el("p", { class: "quiet" }, `Last checked ${biography.checked}. Biographies are not scored.`),
    el(
      "p",
      {},
      el("a", { href: pageUrl("language.html", { code: language.code }) }, `Back to ${language.language}`),
    ),
  ];
}

// Every biography we have, for a page opened without a known id.
function biographyLinks(data) {
  const items = languageList(data).flatMap((language) =>
    Object.values(language.biographies || {}).map((biography) =>
      el(
        "li",
        {},
        el(
          "a",
          { href: pageUrl("biography.html", { lang: language.code, id: biography.id }) },
          `${biography.headword} (${language.language})`,
        ),
      ),
    ),
  );
  return el("ul", { class: "biography-list" }, ...items);
}

function conceptList(rows) {
  return rows.length
    ? el("ul", { class: "concept-list" }, ...rows)
    : el("p", { class: "quiet" }, "Nothing in this list so far.");
}

/* Concept page parts */

const DOT_LABELS = {
  word: "Word",
  phrase: "Phrase",
  none: "Not found",
};

// A dot for a form: full = word, half = phrase, empty = none. It is decoration:
// a text label always sits next to it.
function formDot(form) {
  const svg = svgEl(
    "svg",
    { class: "form-dot", viewBox: "0 0 20 20", "aria-hidden": "true" },
    svgEl("circle", { class: "form-dot-ring", cx: 10, cy: 10, r: 8 }),
  );
  if (form === "word") svg.append(svgEl("circle", { class: "form-dot-fill", cx: 10, cy: 10, r: 8 }));
  if (form === "phrase") svg.append(svgEl("path", { class: "form-dot-fill", d: "M10 2a8 8 0 0 0 0 16z" }));
  return svg;
}

function dotLegend() {
  const items = [
    ["word", "Full dot: a word"],
    ["phrase", "Half dot: a phrase"],
    ["none", "Empty dot: not found in the references checked"],
  ];
  return el(
    "ul",
    { class: "dot-legend", "aria-label": "What the dots mean" },
    ...items.map(([form, label]) => el("li", {}, formDot(form), label)),
  );
}

// A line under a dot on what the entry's status means for the score.
function dotStatus(entry) {
  const key = entry.breakdown;
  if (["none", "needs-checking"].includes(key)) return [];
  const role = { home: ", home concept", rivalry: ", rivalry word" }[entry.scoring] || "";
  return [el("span", { class: "dot-status" }, `${STATUS_LABELS[key] || key}${role}`)];
}

// One dot per language; each links to that language's entry further down.
function dotRow(data, concept) {
  const items = languageList(data).map((language) => {
    const entry = findEntry(language, concept.id);
    return el(
      "li",
      {},
      el(
        "a",
        { href: `#entry-${language.code}` },
        formDot(entry.form),
        el("span", { class: "dot-language" }, language.language),
        el("span", { class: "dot-form" }, DOT_LABELS[entry.form]),
        ...dotStatus(entry),
      ),
      ...checkingLabels(entry),
    );
  });
  return el("ul", { class: "dot-row" }, ...items);
}

// One language's entry for a concept, also when nothing was found.
function entryCard(data, language, entry) {
  const found =
    entry.form === "none"
      ? [notFoundText(entry)]
      : [wordText(language, entry), " ", el("span", { class: "form-tag" }, formLabel(entry.form)), ...entryBadges(entry)];
  return el(
    "article",
    { class: entryClass("word-card", entry), id: `entry-${language.code}` },
    el(
      "h3",
      { class: "entry-language" },
      el("a", { href: pageUrl("language.html", { code: language.code }) }, language.language),
    ),
    el("p", { class: "word-card-title" }, ...found, ...checkingLabels(entry)),
    entryDetails(language, entry),
    ...cardActions(data, language, entry, entryCardUrl(language, entry)),
  );
}

// Says which language the concept is named after, where it isn't counted.
function homeLanguageNote(data, concept) {
  const home = data.languages[concept.source_lang];
  if (!home || concept.kind === "rivalry") return [];
  return [
    el(
      "p",
      { class: "quiet" },
      `Home concept of ${home.language}: named after its word, so it is shown there but not counted in its own score.`,
    ),
  ];
}

// Every concept, one list per corner.
function conceptLinks(data) {
  return data.corners.flatMap((corner) => [
    el("h2", {}, cornerLabel(corner)),
    el(
      "ul",
      {},
      ...data.concepts
        .filter((concept) => concept.corner === corner)
        .map((concept) => el("li", {}, conceptLink(data, concept.id))),
    ),
  ]);
}

/* Compare page parts */

// The URL holds the selection: compare.html?lang=de&lang=vi, optionally with
// &group=major. Two or three picks overlay on one hexagon. A group is always
// shown language by language, side by side, and is never merged into one figure.
const MAX_PICKS = 3;

const GROUP_LABELS = {
  major: "Major languages",
  collaborative: "Collaborative languages",
};

function groupLabel(group) {
  return GROUP_LABELS[group] || group;
}

function groupNames(data) {
  return [...new Set(languageList(data).map((language) => language.group))].sort();
}

function groupMembers(data, group) {
  return languageList(data).filter((language) => language.group === group);
}

// The selection in a query string, plus a note for anything left out of it.
function readSelection(data, search) {
  const query = new URLSearchParams(search);
  const asked = query.getAll("lang").map((code) => code.trim().toLowerCase()).filter(Boolean);
  const unique = [...new Set(asked)];
  // Object.hasOwn, so that ?lang=constructor is an unknown code as well.
  const known = unique.filter((code) => Object.hasOwn(data.languages, code));
  const unknown = unique.filter((code) => !known.includes(code));
  const askedGroup = (query.get("group") || "").trim().toLowerCase();
  const group = groupNames(data).includes(askedGroup) ? askedGroup : "";

  const notes = [];
  if (unknown.length) notes.push(`We don't know these language codes yet: ${unknown.join(", ")}.`);
  if (known.length > MAX_PICKS) notes.push(`Only the first ${MAX_PICKS} languages are shown.`);
  if (askedGroup && !group) notes.push(`There is no group called “${askedGroup}”.`);
  return { picks: known.slice(0, MAX_PICKS), group, notes };
}

function selectionUrl({ picks, group }) {
  const params = picks.map((code) => ["lang", code]);
  if (group) params.push(["group", group]);
  return pageUrl("compare.html", params);
}

// The languages on show: the picks, then the group's other members.
function selectedLanguages(data, { picks, group }) {
  const others = group ? groupMembers(data, group).filter(({ code }) => !picks.includes(code)) : [];
  return [...picks.map((code) => data.languages[code]), ...others];
}

// Sorts every concept by which of the languages hold it in a word:
//   only     language code -> concept ids held by that language alone
//   shared   [{ id, holders }] for concepts held by two or more
//   neither  concept ids held by none of them
function compareWords(data, languages) {
  const result = {
    only: new Map(languages.map(({ code }) => [code, []])),
    shared: [],
    neither: [],
  };
  for (const { id } of data.concepts) {
    const holders = languages.filter((language) => findEntry(language, id).holds_word);
    if (holders.length === 0) result.neither.push(id);
    else if (holders.length === 1) result.only.get(holders[0].code).push(id);
    else result.shared.push({ id, holders });
  }
  return result;
}

function languageLink({ language, code }) {
  return el("a", { href: pageUrl("language.html", { code }) }, language);
}

function joinNames(names) {
  if (names.length < 2) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

// A line sample in a series' colour and line style, for the legend.
function seriesSwatch(index) {
  return svgEl(
    "svg",
    { class: "series-swatch", viewBox: "0 0 36 12", "aria-hidden": "true" },
    svgEl("line", { class: `hex-shape hex-series-${index % 4}`, x1: 0, y1: 6, x2: 36, y2: 6 }),
  );
}

function overlaidHexagon(data, languages) {
  const series = languages.map((language) => languageSeries(data, language));
  const names = languages.map(({ language }) => language);
  return el(
    "div",
    {},
    drawHexagon(data.corners, series, { label: `Scores overlaid: ${joinNames(names)}` }),
    el(
      "ul",
      { class: "series-legend", "aria-label": "Which line is which language" },
      ...languages.map((language, index) =>
        el("li", {}, seriesSwatch(index), languageLink(language)),
      ),
    ),
  );
}

// One hexagon per language, each with its own scores.
function sideBySideHexagons(data, languages) {
  return el(
    "div",
    { class: "hexagon-row" },
    ...languages.map((language) =>
      el(
        "figure",
        {},
        drawHexagon(data.corners, [languageSeries(data, language)], {
          label: `Concepts named by ${language.language}, one count per corner`,
        }),
        el("figcaption", {}, languageLink(language)),
      ),
    ),
  );
}

function scoreCell({ summary, statuses, points }) {
  return el(
    "td",
    {},
    el("span", { class: "score-summary" }, summary),
    el("span", { class: "score-detail" }, `${points} points`),
    el("span", { class: "score-detail" }, statusBreakdown(statuses)),
  );
}

// What keeps the numbers of two languages from meaning the same thing.
function compareNotes(languages) {
  const reviewed = languages.filter((language) => language.reviewed);
  const others = languages.filter((language) => !language.reviewed);
  const notes = [
    "The number of concepts differs between languages, because each language's home concepts are left out of its own count.",
  ];
  if (reviewed.length && others.length) {
    const names = (list) => joinNames(list.map(({ language }) => language));
    notes.push(
      `${names(reviewed)} went through the review; ${names(others)} did not and keeps the old points, so these numbers are not like for like.`,
    );
  }
  return notes.map((note) => el("p", { class: "quiet" }, note));
}

function scoreTable(data, languages) {
  return el(
    "div",
    { class: "scroll-x", tabindex: "0", role: "region", "aria-label": "Scores per corner" },
    el(
      "table",
      { class: "score-table" },
      el("caption", {}, "Concepts named per corner, with the status of each"),
      el(
        "thead",
        {},
        el(
          "tr",
          {},
          el("th", { scope: "col" }, "Corner"),
          ...languages.map((language) =>
            el(
              "th",
              { scope: "col" },
              language.language,
              ...(language.reviewed
                ? []
                : [" ", el("span", { class: "form-tag" }, NOT_YET_REVIEWED)]),
            ),
          ),
        ),
      ),
      el(
        "tbody",
        {},
        ...data.corners.map((corner) =>
          el(
            "tr",
            {},
            el("th", { scope: "row" }, signTile(corner), cornerLabel(corner)),
            ...languages.map((language) => scoreCell(language.corners[corner])),
          ),
        ),
      ),
    ),
  );
}

// Lines for the languages that have a phrase for a concept instead of a word.
function phraseLines(languages, id) {
  return languages.flatMap((language) => {
    const entry = findEntry(language, id);
    if (entry.holds_word || entry.form === "none") return [];
    const kind = entry.form === "phrase" ? "a phrase" : "a loose match";
    return [
      el(
        "p",
        { class: entryClass("compare-phrase", entry) },
        `${language.language} has ${kind}: `,
        wordText(language, entry),
        ...checkingLabels(entry),
      ),
    ];
  });
}

function onlyRow(data, language, others, id) {
  const entry = findEntry(language, id);
  return el(
    "li",
    { class: entryClass("concept-row", entry) },
    el(
      "p",
      { class: "counted-word" },
      wordText(language, entry),
      ...entryBadges(entry),
      ...checkingLabels(entry),
    ),
    el("p", { class: "counted-meaning" }, conceptLink(data, id)),
    ...phraseLines(others, id),
  );
}

function sharedRow(data, languages, { id, holders }) {
  return el(
    "li",
    { class: "concept-row" },
    ...holders.map((language) => {
      const entry = findEntry(language, id);
      return el(
        "p",
        { class: entryClass("counted-word", entry) },
        el("span", { class: "form-tag" }, `${language.language}: `),
        wordText(language, entry),
        ...entryBadges(entry),
        ...checkingLabels(entry),
      );
    }),
    el("p", { class: "counted-meaning" }, conceptLink(data, id)),
    ...phraseLines(languages.filter((language) => !holders.includes(language)), id),
  );
}

function onlyColumn(data, language, languages, ids) {
  const others = languages.filter((other) => other !== language);
  return el(
    "section",
    { class: "compare-column" },
    el("h3", {}, `Only in ${language.language} (${ids.length})`),
    conceptList(ids.map((id) => onlyRow(data, language, others, id))),
  );
}

// With three or more languages, the column is split by how many hold the word,
// and each row names its holders, so nothing has to be guessed.
function sharedColumn(data, languages, shared) {
  const total = languages.length;
  const parts = [];
  if (total === 2) {
    parts.push(conceptList(shared.map((item) => sharedRow(data, languages, item))));
  } else {
    for (let count = total; count >= 2; count -= 1) {
      const items = shared.filter(({ holders }) => holders.length === count);
      if (!items.length) continue;
      parts.push(
        el("p", { class: "compare-subhead" }, count === total ? `In all ${total}` : `In ${count} of ${total}`),
        conceptList(items.map((item) => sharedRow(data, languages, item))),
      );
    }
    if (!parts.length) parts.push(conceptList([]));
  }
  return el(
    "section",
    { class: "compare-column" },
    el("h3", {}, `Shared (${shared.length})`),
    ...parts,
  );
}

function wordColumns(data, languages) {
  const { only, shared, neither } = compareWords(data, languages);
  const onlyColumns = languages.map((language) =>
    onlyColumn(data, language, languages, only.get(language.code)),
  );
  const middle = sharedColumn(data, languages, shared);
  // Two languages read A, shared, B. More keep their columns together, shared last.
  const columns =
    languages.length === 2 ? [onlyColumns[0], middle, onlyColumns[1]] : [...onlyColumns, middle];
  const rest = neither.length === 1 ? "1 concept has" : `${neither.length} concepts have`;
  return [
    el(
      "p",
      { class: "quiet" },
      "“Only in” means that language has a word for the concept and the others shown here don't, as far as the references checked go. Where one of them has a phrase, it is noted.",
    ),
    el("div", { class: "compare-columns" }, ...columns),
    ...(neither.length
      ? [el("p", { class: "quiet" }, `${rest} no single word in any of these languages in the references checked.`)]
      : []),
  ];
}

function renderComparison(out, data, selection) {
  const languages = selectedLanguages(data, selection);
  const names = languages.map(({ language }) => language);
  document.title = names.length ? `Compare ${joinNames(names)} · Languages` : "Compare · Languages";

  if (languages.length < 2) {
    out.replaceChildren(
      el(
        "p",
        { class: "quiet" },
        languages.length
          ? `Pick one more language, or a group, to compare with ${names[0]}.`
          : "Pick two or three languages, or a group, to start.",
      ),
    );
    return;
  }

  const hexagons = selection.group
    ? [
        el(
          "p",
          { class: "quiet" },
          `${groupLabel(selection.group)}, language by language. Each one keeps its own numbers; nothing is merged into a figure for the group.`,
        ),
        sideBySideHexagons(data, languages),
      ]
    : [overlaidHexagon(data, languages)];

  out.replaceChildren(
    el("h2", {}, "Scores"),
    ...hexagons,
    scoreTable(data, languages),
    el("p", { class: "quiet" }, SCORE_NOTE),
    ...compareNotes(languages),
    el("h2", {}, "Words"),
    ...wordColumns(data, languages),
  );
}

function pickerOption(type, name, value, text, checked) {
  const input = el("input", { type, name, value });
  input.checked = checked;
  return { input, label: el("label", { class: "picker-option" }, input, text) };
}

// The language and group choices. onChange gets called after every change,
// with `selection` already updated.
function comparePicker(data, selection, onChange) {
  const languageOptions = languageList(data).map(({ language, code }) =>
    pickerOption("checkbox", "lang", code, language, selection.picks.includes(code)),
  );
  const groupOptions = [
    pickerOption("radio", "group", "", "No group", !selection.group),
    ...groupNames(data).map((group) => {
      const members = groupMembers(data, group).map(({ language }) => language);
      const text = `${groupLabel(group)}: ${joinNames(members)}`;
      return pickerOption("radio", "group", group, text, selection.group === group);
    }),
  ];

  // At the limit, the remaining boxes wait until one is unticked.
  function limitPicks() {
    const full = selection.picks.length >= MAX_PICKS;
    for (const { input } of languageOptions) input.disabled = full && !input.checked;
  }

  const form = el(
    "form",
    { class: "compare-picker" },
    el(
      "fieldset",
      {},
      el("legend", {}, `Languages (up to ${MAX_PICKS})`),
      ...languageOptions.map(({ label }) => label),
    ),
    el(
      "fieldset",
      {},
      el("legend", {}, "One group, shown side by side (optional)"),
      ...groupOptions.map(({ label }) => label),
    ),
  );
  form.addEventListener("submit", (event) => event.preventDefault());
  form.addEventListener("change", ({ target }) => {
    if (target.name === "group") {
      selection.group = target.value;
    } else if (target.checked) {
      selection.picks.push(target.value);
    } else {
      selection.picks = selection.picks.filter((code) => code !== target.value);
    }
    limitPicks();
    onChange();
  });
  limitPicks();
  return form;
}

/* Contribute page parts */

// The mailto: link for a filled-in form. Every part is encoded, so text from
// the form can't add mail headers. Line breaks are CRLF, as mailto: expects.
function contributeMailto({ language, concept, suggestion, audio, name }) {
  const lines = [`Language: ${language}`, `Concept: ${concept}`];
  if (suggestion) lines.push("", "Suggestion:", suggestion, "");
  if (audio) lines.push("I can record audio for this entry.");
  if (name) lines.push(`Name: ${name}`);

  const subject = encodeURIComponent(`Languages: ${language}`);
  const body = encodeURIComponent(lines.join("\n").replace(/\r?\n/g, "\r\n"));
  return `mailto:${CONTACT_EMAIL}?subject=${subject}&body=${body}`;
}

function placeholderOption(label) {
  return el("option", { value: "" }, label);
}

function languageOptions(data) {
  return [
    placeholderOption("Choose a language"),
    ...languageList(data).map(({ language }) => el("option", { value: language }, language)),
    el("option", { value: "Another language" }, "Another language"),
  ];
}

// One group per corner. The value is what the email says, so it keeps the id.
function conceptOptions(data) {
  return [
    placeholderOption("Choose a concept"),
    ...data.corners.map((corner) =>
      el(
        "optgroup",
        { label: cornerLabel(corner) },
        ...data.concepts
          .filter((concept) => concept.corner === corner)
          .map(({ id, meaning }) => el("option", { value: `${meaning} (${id})` }, meaning)),
      ),
    ),
    el("option", { value: "A concept not on this list" }, "A concept not on this list"),
  ];
}

/* Header and footer */

function currentFile() {
  return location.pathname.split("/").pop() || "index.html";
}

function renderHeader() {
  const header = document.getElementById("site-header");
  if (!header) return;

  const items = NAV.map(({ label, href }) => {
    const link = el("a", { href: pageUrl(href) }, label);
    if (href === currentFile()) link.setAttribute("aria-current", "page");
    return el("li", {}, link);
  });

  header.before(el("a", { class: "skip-link", href: "#main" }, "Skip to content"));
  header.append(
    el(
      "div",
      { class: "site-header-inner" },
      el("a", { class: "site-title", href: pageUrl("index.html") }, compass(true), "Languages"),
      el("nav", { class: "site-nav", "aria-label": "Main" }, el("ul", {}, ...items)),
    ),
  );
}

function renderFooter() {
  const footer = document.getElementById("site-footer");
  if (!footer) return;

  footer.append(
    el(
      "div",
      { class: "site-footer-inner" },
      compass(true),
      el(
        "p",
        {},
        "A low score reflects how far the sources cover a language, not the language's worth. ",
        el("a", { href: pageUrl("methods.html") }, "How the scores work"),
        ".",
      ),
      el("p", {}, "Languages is the pilot site of Cooperation Atlas."),
    ),
  );
}

/* Pages */

/* Full index: map, profiles, concept pages, word library, compare and Methods numbers.
   All of it reads site/index-data/, written by the index build. Numbers come from that data, never from this file.
   manifest.json is small and always fetched fresh; everything else is fetched on demand with the manifest's version. */

const EN_WIKT = "https://en.wiktionary.org/wiki/";
const JEV_NOTE = "machine-classified with Jev, checked by sample";
const INDEX_ONLY_PAGES = new Set(["start", "concept-index", "full-index", "methods"]);
const GRADE_MARKS = { strong: "●", moderate: "■", thin: "▲" };
const GAP_TIER_TEXT = {
  may_be_unclassified: "may be in the part not classified yet",
  near_uncertain: "close senses were marked uncertain, so they stay out of the concepts",
  near_out_of_scope: "close senses were judged out of scope",
  not_found_partly_classified: "not found in the classified part, and part of this dictionary isn't classified yet",
  not_found_thin_source: "not found in this small source",
  not_found_in_this_source: "not found in this source",
};
const MARK_NOTES = {
  corner_doubtful: "The naming step doubted that this concept fits its corner.",
  omw_low_agreement: "Wordnets agree only weakly that these words belong together.",
  few_names_may_be_budget: "Few languages show a word here, but other languages have unclassified senses close by, so this may change.",
};
const PAGE_SIZE = 50;

let manifestPromise = null;
let entrySections = {};
const indexFiles = new Map();

function loadManifest() {
  if (!manifestPromise) {
    manifestPromise = fetch(new URL("index-data/manifest.json", BASE), { cache: "no-cache" }).then((response) => {
      if (!response.ok) throw new Error(`manifest.json: HTTP ${response.status}`);
      return response.json();
    }).then((manifest) => {
      entrySections = manifest.sections;
      return manifest;
    });
  }
  return manifestPromise;
}

async function loadConceptList(manifest) {
  const parts = Array.from({ length: manifest.concept_list_parts }, (_, n) => loadIndexFile(manifest, `concept-list-${n}.json`));
  return (await Promise.all(parts)).flat();
}

function loadIndexFile(manifest, path) {
  if (!indexFiles.has(path)) {
    indexFiles.set(
      path,
      fetch(new URL(`index-data/${path}?v=${manifest.v}`, BASE)).then((response) => {
        if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
        return response.json();
      }),
    );
  }
  return indexFiles.get(path);
}

// Same rule as fold() in the index build: case and accents off.
function foldText(text) {
  return text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").normalize("NFC").trim();
}

function searchKey(text) {
  const chars = Array.from(foldText(text));
  if (!chars.length) return "";
  return chars[0].codePointAt(0) >= 0x2e80 ? chars[0] : chars.slice(0, 2).join("");
}

// 32-bit FNV-1a over code points, as in the index build.
function fnvHash(text) {
  let hash = 0x811c9dc5;
  for (const char of text) hash = Math.imul(hash ^ char.codePointAt(0), 0x01000193) >>> 0;
  return hash >>> 0;
}

function entryUrl(packed, word, code) {
  if (packed === "=") return `${EN_WIKT}${word.replaceAll(" ", "_")}#${entrySections[code]}`;
  if (packed === "^") return `https://${code}.wiktionary.org/wiki/${word.replaceAll(" ", "_")}`;
  if (packed.startsWith("~")) return EN_WIKT + packed.slice(1);
  if (packed.startsWith("^")) {
    const end = packed.indexOf("^", 1);
    return `https://${packed.slice(1, end)}.wiktionary.org/wiki/${packed.slice(end + 1)}`;
  }
  return packed;
}

function number(value) {
  return Number(value).toLocaleString("en-GB");
}

function percent(part, whole) {
  if (!whole) return "0%";
  const share = (part / whole) * 100;
  return `${share < 10 && share > 0 ? share.toFixed(1) : Math.round(share)}%`;
}

function gradeBadge(info) {
  return el(
    "span",
    { class: `grade grade-${info.grade}` },
    `${GRADE_MARKS[info.grade]} ${info.grade === "thin" ? "thin evidence" : `${info.grade} evidence`}`,
  );
}

function autoMark() {
  return el(
    "a",
    { class: "auto-label", href: `${pageUrl("methods.html")}#auto-labels`, title: "Named after its most typical gloss, not reviewed" },
    "auto-label",
  );
}

function conceptUrl(id) {
  return pageUrl("concept-index.html", { id });
}

function conceptRef(id, label, auto) {
  return el("span", {}, el("a", { href: conceptUrl(id) }, label), ...(auto ? [" ", autoMark()] : []));
}

function dictionaryLink(word, packed, language) {
  return el("a", { class: "index-word", href: entryUrl(packed, word, language), rel: "noopener", lang: language || "" }, word);
}

function statusTag(manifest, index) {
  return el("span", { class: "form-tag" }, manifest.statuses[index]);
}

function evidencePanel(info) {
  const notes = [
    el("p", {}, gradeBadge(info), ` for ${info.name}. Every word here is ${JEV_NOTE}.`),
    el(
      "p",
      {},
      `Dictionary: ${number(info.entries)} entries, ${number(info.senses)} senses scanned. ${number(info.candidates)} senses were candidates for the index, ${info.not_classified ? `and ${number(info.classified)} of those (${percent(info.classified, info.candidates)}) are classified so far` : "and all of them are classified"}.`,
    ),
    el(
      "p",
      {},
      `${number(info.in_scope)} senses are in scope. ${number(info.uncertain)} (${percent(info.uncertain, info.classified)} of those classified) are uncertain and left out of the concepts. Sample precision: ${Math.round(info.precision * 100)}%.`,
    ),
  ];
  if (info.not_classified) {
    notes.push(
      el(
        "p",
        {},
        `${number(info.not_classified)} candidates are not classified yet, so a concept with no word here can simply be a sense nobody has read yet.`,
      ),
    );
  }
  if (info.not_placed) {
    notes.push(
      el(
        "p",
        {},
        `${number(info.not_placed)} in-scope senses are in no concept${info.native_unplaced ? `, ${number(info.native_unplaced)} of them because their gloss is not in English and concepts are built from English glosses` : ""}. You can still find them in the full index, so a concept with no word here doesn't show that ${info.name} has none.`,
      ),
    );
  }
  if (info.thin) {
    notes.push(
      el("p", { class: "thin-note" }, "Thin evidence: this dictionary is small, so what it shows and doesn't show says little about the language."),
    );
  }
  return el("div", { class: `evidence-panel${info.thin ? " evidence-thin" : ""}` }, ...notes);
}

function reviewBanner(info) {
  return el(
    "p",
    { class: "review-banner" },
    info.reviewed
      ? `Reviewed language: its curated profile was checked against dictionaries. The index view is ${JEV_NOTE}.`
      : `Machine-classified language: not reviewed by a person. The index view is ${JEV_NOTE}.`,
  );
}

function profileTabs(code, active, reviewed) {
  const tab = (label, url, on) =>
    el("a", { class: "profile-tab", href: url, ...(on ? { "aria-current": "page" } : {}) }, label);
  return el(
    "nav",
    { class: "profile-tabs", "aria-label": "Views of this language" },
    tab(reviewed ? "Reviewed profile" : "Pilot profile", pageUrl("language.html", { code }), active === "curated"),
    tab("Index view", pageUrl("language.html", { code, view: "index" }), active === "index"),
  );
}

function cornerCountTable(manifest, info) {
  return el(
    "div",
    { class: "scroll-x", tabindex: "0", role: "region", "aria-label": "Index concepts named per corner" },
    el(
      "table",
      { class: "index-table" },
      el("caption", {}, "Index concepts named, per corner"),
      el("thead", {}, el("tr", {}, el("th", { scope: "col" }, "Corner"), el("th", { scope: "col" }, "Concepts named"), el("th", { scope: "col" }, "Share"))),
      el(
        "tbody",
        {},
        ...manifest.corners.map((corner) =>
          el(
            "tr",
            {},
            el("th", { scope: "row" }, corner.label),
            el("td", {}, `${number(info.corners[corner.id])} of ${number(corner.total)}`),
            el("td", {}, percent(info.corners[corner.id], corner.total)),
          ),
        ),
      ),
    ),
  );
}

function statusMix(manifest, profile) {
  const total = Object.values(profile.status).reduce((sum, count) => sum + count, 0);
  const parts = manifest.statuses
    .filter((status) => profile.status[status])
    .map((status) => `${number(profile.status[status])} ${status} (${percent(profile.status[status], total)})`);
  return el(
    "p",
    {},
    `Status of the ${number(total)} senses in concepts, from dictionary labels: ${parts.join(", ")}. “Everyday” means the dictionary gave no restricting label.`,
  );
}

function topWords(manifest, code, profile) {
  return el(
    "div",
    {},
    ...manifest.corners.map((corner) =>
      el(
        "details",
        { class: "index-details" },
        el("summary", {}, `${corner.label}: top words`),
        el(
          "ul",
          { class: "index-list" },
          ...profile.top[corner.id].map((item) =>
            el(
              "li",
              {},
              dictionaryLink(item.word, item.url, code),
              " ",
              statusTag(manifest, item.status),
              el("span", { class: "index-gloss" }, item.gloss),
              el("span", { class: "index-sub" }, "Concept: ", conceptRef(item.concept, item.label, item.auto)),
            ),
          ),
        ),
      ),
    ),
  );
}

function weakNote(info, what) {
  return info.thin
    ? [el("p", { class: "thin-note" }, `Weak: ${info.name} has thin evidence, so read its ${what} as a hint at most.`)]
    : [];
}

function givesList(manifest, code, info, profile) {
  const names = (codes) => joinNames(codes.map((other) => manifest.languages[other].name));
  return el(
    "section",
    {},
    el("h2", {}, "Gives"),
    el(
      "p",
      {},
      `Concepts only ${info.name} or one or two other languages name in the index: ${number(profile.gives_total)}, the clearest ${number(profile.gives.length)} shown. Another language's word may sit in a gloss the concepts can't place, or be absent from its dictionary, so these are leads, not findings.`,
    ),
    ...weakNote(info, "gives"),
    el(
      "ul",
      { class: "index-list" },
      ...profile.gives.map((item) =>
        el(
          "li",
          {},
          conceptRef(item.id, item.label, item.auto),
          el(
            "span",
            { class: "index-gloss" },
            ...item.words.flatMap((word, index) => [...(index ? [", "] : []), dictionaryLink(word[0], word[1], code)]),
          ),
          el(
            "span",
            { class: "index-sub" },
            `${item.others.length ? `Also named by ${names(item.others)}.` : "No other language here so far."}${item.open ? ` ${number(item.open)} other ${item.open === 1 ? "language has" : "languages have"} unclassified senses close by.` : ""}`,
          ),
        ),
      ),
    ),
  );
}

function gapsList(manifest, code, info, profile) {
  const tiers = manifest.gap_tiers
    .filter((tier) => profile.gap_tiers[tier])
    .map((tier) => `${number(profile.gap_tiers[tier])}: ${GAP_TIER_TEXT[tier]}`);
  return el(
    "section",
    {},
    el("h2", {}, "Gaps"),
    el(
      "p",
      {},
      `Concepts most languages in the index name and ${info.name} shows no word for so far: ${number(profile.gaps_total)}, the ${number(profile.gaps.length)} most widely named shown. A gap describes this index, not the language. It never means ${info.name} has no word.`,
    ),
    ...weakNote(info, "gaps"),
    ...(info.native_open
      ? [el("p", { class: "quiet" }, `${number(info.native_open)} unclassified candidates have glosses in another language than English, which the vector check can't compare.`)]
      : []),
    ...(tiers.length ? [el("ul", {}, ...tiers.map((line) => el("li", {}, line)))] : []),
    el(
      "ul",
      { class: "index-list" },
      ...profile.gaps.map((item) =>
        el(
          "li",
          {},
          conceptRef(item.id, item.label, item.auto),
          el("span", { class: "index-sub" }, `Named by ${item.named_by} languages. ${GAP_TIER_TEXT[manifest.gap_tiers[item.tier]]}.`),
          ...(item.nearest
            ? [
                el(
                  "span",
                  { class: "index-gloss" },
                  "Closest unclassified sense: ",
                  dictionaryLink(item.nearest[0], item.nearest[2], code),
                  `, “${item.nearest[1]}”`,
                ),
              ]
            : []),
        ),
      ),
    ),
  );
}

async function indexProfilePage(manifest, code) {
  const main = document.getElementById("main");
  const title = document.getElementById("profile-title");
  const info = manifest.languages[code];
  title.textContent = info.name;
  document.title = `How ${info.name} names cooperation · Languages`;
  const profile = await loadIndexFile(manifest, `lang/${code}/profile.json`);
  if (info.pilot) main.append(profileTabs(code, "index", info.reviewed));
  main.append(
    reviewBanner(info),
    el("h2", {}, `How ${info.name} names cooperation`),
    evidencePanel(info),
    cornerCountTable(manifest, info),
    el("p", { class: "quiet" }, "These counts follow the size and glosses of the dictionary, so they are no measure of the language."),
    statusMix(manifest, profile),
    el("h2", {}, "Top words per corner"),
    el("p", { class: "quiet" }, "Each word links to its Wiktionary entry. Ranked by dictionary status, then frequency."),
    topWords(manifest, code, profile),
    givesList(manifest, code, info, profile),
    gapsList(manifest, code, info, profile),
    el("p", {}, el("a", { href: pageUrl("full-index.html", { lang: code }) }, `All ${info.name} words in the full index`)),
  );
}

function indexLanguageLinks(manifest) {
  const languages = manifest.langs.map((code) => [code, manifest.languages[code]]).sort((a, b) => a[1].name.localeCompare(b[1].name, "en"));
  return el(
    "ul",
    { class: "index-language-links" },
    ...languages.map(([code, info]) =>
      el("li", {}, el("a", { href: pageUrl("language.html", { code }) }, info.name), " ", gradeBadge(info)),
    ),
  );
}

/* Map */

function shareClass(share, largest) {
  return largest ? Math.min(4, Math.floor((share / largest) * 5)) : 0;
}

function pointShape(info, bin) {
  const [x, y] = info.xy;
  const common = { class: `map-point map-bin-${bin}` };
  if (info.grade === "strong") return svgEl("circle", { ...common, cx: x, cy: y, r: 8 });
  if (info.grade === "moderate") return svgEl("rect", { ...common, x: x - 7, y: y - 7, width: 14, height: 14 });
  return svgEl("polygon", { ...common, points: `${x},${y - 9} ${x + 9},${y + 7} ${x - 9},${y + 7}` });
}

function drawMap(manifest, cornerId) {
  const corner = manifest.corners.find(({ id }) => id === cornerId);
  const codes = manifest.langs.filter((code) => manifest.languages[code].xy);
  const shares = manifest.langs.map((code) => manifest.languages[code].corners[cornerId] / corner.total);
  const largest = Math.max(...shares);
  const svg = svgEl(
    "svg",
    { class: "world-map", viewBox: "0 20 1000 400", role: "group", "aria-label": `Languages as points, coloured by concepts named in ${corner.label}. The list below holds the same data.` },
    svgEl("image", { href: new URL(`index-data/map-land.svg?v=${manifest.v}`, BASE).href, x: 0, y: 0, width: 1000, height: 500 }),
  );
  for (const code of codes) {
    const info = manifest.languages[code];
    const share = info.corners[cornerId] / corner.total;
    const bin = shareClass(share, largest);
    const title = svgEl("title", {});
    title.textContent = `${info.name}: ${info.corners[cornerId]} of ${corner.total}, ${info.grade} evidence`;
    const label = svgEl("text", { class: "map-label", x: info.xy[0] + 11, y: info.xy[1] + 4 });
    label.textContent = code;
    svg.append(svgEl("a", { href: pageUrl("language.html", { code }) }, title, pointShape(info, bin), label));
  }
  return { svg, largest };
}

function mapLegend(largest) {
  const bins = [0, 1, 2, 3, 4].map((bin) =>
    el("span", { class: "legend-item" }, el("span", { class: `legend-swatch map-bin-${bin}` }), `${Math.round((bin / 5) * largest * 100)}%+`),
  );
  return el(
    "div",
    { class: "map-legend" },
    el("p", {}, "Colour: share of this corner's index concepts named so far. ", ...bins),
    el("p", {}, "Shape: evidence grade. ● strong, ■ moderate, ▲ thin."),
  );
}

function mapList(manifest, cornerId) {
  const corner = manifest.corners.find(({ id }) => id === cornerId);
  const rows = manifest.langs
    .map((code) => [code, manifest.languages[code]])
    .sort((a, b) => a[1].name.localeCompare(b[1].name, "en"))
    .map(([code, info]) =>
      el(
        "tr",
        {},
        el("th", { scope: "row" }, el("a", { href: pageUrl("language.html", { code }) }, info.name)),
        el("td", {}, `${number(info.corners[cornerId])} of ${number(corner.total)}`),
        el("td", {}, gradeBadge(info)),
        el("td", {}, percent(info.classified, info.candidates)),
        el("td", {}, info.reviewed ? "reviewed" : "machine-classified"),
      ),
    );
  return el(
    "div",
    { class: "scroll-x", tabindex: "0", role: "region", "aria-label": "All languages, the same data as the map" },
    el(
      "table",
      { class: "index-table" },
      el("caption", {}, `Languages and ${corner.label}`),
      el(
        "thead",
        {},
        el(
          "tr",
          {},
          ...["Language", "Concepts named", "Evidence", "Candidates classified", "Checked by"].map((head) => el("th", { scope: "col" }, head)),
        ),
      ),
      el("tbody", {}, ...rows),
    ),
  );
}

function renderStart(manifest) {
  const box = document.getElementById("index-map");
  const mapBox = el("div", { class: "map-box" });
  const listBox = el("div", {});
  const pick = el(
    "select",
    { id: "map-corner", class: "index-select" },
    ...manifest.corners.map(({ id, label }) => el("option", { value: id }, label)),
  );
  const draw = () => {
    const { svg, largest } = drawMap(manifest, pick.value);
    mapBox.replaceChildren(svg, mapLegend(largest));
    listBox.replaceChildren(mapList(manifest, pick.value));
  };
  pick.addEventListener("change", draw);
  const asked = param("corner");
  if (manifest.corners.some(({ id }) => id === asked)) pick.value = asked;
  else pick.value = manifest.corners[0].id;
  const grid = el(
    "ul",
    { class: "sign-grid", "data-anim": "", "aria-label": "The six corners" },
    ...manifest.corners
      .filter(({ id }) => SIGN_ID[CORNER_ALIAS[id] || id])
      .map(({ id, label }, index) => {
        const corner = CORNER_ALIAS[id] || id;
        return el(
          "li",
          { class: `tile-${corner}`, style: `--i:${index}` },
          svgEl("svg", { class: "sign", viewBox: "0 0 54 54", "aria-hidden": "true", focusable: "false" }, svgEl("use", { href: `#${SIGN_ID[corner]}` })),
          el("span", { class: "sign-name" }, label),
        );
      }),
  );
  drawSprite();
  reveal(grid);
  box.append(
    grid,
    el("label", { class: "index-field", for: "map-corner" }, "Corner shown on the map", pick),
    mapBox,
    el(
      "p",
      { class: "quiet" },
      `Each point is a language, placed by Glottolog coordinates, not a country. Colour follows how many of the ${number(manifest.totals.concepts)} index concepts the language shows a word for, and so depends on dictionary size and on how many glosses are in English, not on a language's worth. Map: Natural Earth; coordinates: Glottolog through Grambank and WALS.`,
    ),
    listBox,
  );
  draw();
}

/* Concept page */

function wordLine(manifest, code, row) {
  const [word, how, status, pos, url, gloss, zipf, band, variety] = row;
  const frequency = band === null ? "no frequency data" : `${manifest.bands[band]}${zipf === null ? "" : ` (Zipf ${zipf})`}`;
  return el(
    "li",
    {},
    dictionaryLink(word, url, code),
    " ",
    statusTag(manifest, status),
    " ",
    el("span", { class: "form-tag" }, manifest.hows[how]),
    ...(variety ? [" ", el("span", { class: "form-tag" }, variety)] : []),
    el("span", { class: "index-gloss" }, `${pos}: ${gloss}`),
    el("span", { class: "index-sub" }, `Frequency: ${frequency}`),
  );
}

function conceptLanguage(manifest, code, rows) {
  const info = manifest.languages[code];
  return el(
    "section",
    { class: "index-language", id: `lang-${code}` },
    el("h3", {}, el("a", { href: pageUrl("language.html", { code, ...(info.pilot ? { view: "index" } : {}) }) }, info.name), " ", gradeBadge(info)),
    ...(info.thin ? [el("p", { class: "thin-note" }, "Thin evidence: a small dictionary, so read this with care.")] : []),
    el("ul", { class: "index-list" }, ...rows.map((row) => wordLine(manifest, code, row))),
  );
}

function conceptAbsent(manifest, concept) {
  const codes = Object.keys(concept.absent).sort((a, b) => manifest.languages[a].name.localeCompare(manifest.languages[b].name, "en"));
  if (!codes.length) return [];
  return [
    el(
      "details",
      { class: "index-details" },
      el("summary", {}, `Languages with no word shown here (${codes.length})`),
      el("p", { class: "quiet" }, "This says what the index found, never that a language has no word."),
      el(
        "ul",
        { class: "index-list" },
        ...codes.map((code) => {
          const [tier, unclassified] = concept.absent[code];
          const info = manifest.languages[code];
          return el(
            "li",
            {},
            el("a", { href: pageUrl("language.html", { code, ...(info.pilot ? { view: "index" } : {}) }) }, info.name),
            " ",
            gradeBadge(info),
            el(
              "span",
              { class: "index-sub" },
              `${GAP_TIER_TEXT[manifest.gap_tiers[tier]]}${unclassified ? ` (${number(unclassified)} close by)` : ""}`,
            ),
          );
        }),
      ),
    ),
  ];
}

async function renderConceptIndex(manifest) {
  const main = document.getElementById("main");
  const title = document.getElementById("concept-title");
  const id = param("id").trim();
  const notFound = () => {
    title.textContent = "We can't find this concept";
    main.append(el("p", {}, "Try the ", el("a", { href: pageUrl("full-index.html") }, "full index"), "."));
  };
  if (!/^[a-z]+-k?\d+$/.test(id)) return notFound();
  const shard = String(fnvHash(id) % manifest.concept_shards).padStart(4, "0");
  const concepts = await loadIndexFile(manifest, `concepts/${shard}.json`);
  if (!Object.hasOwn(concepts, id)) return notFound();
  const concept = concepts[id];
  const corner = manifest.corners.find((item) => item.id === concept.corner);
  title.textContent = concept.label;
  document.title = `${concept.label} · Full index · Languages`;
  if (concept.auto) title.append(" ", autoMark());
  const codes = Object.keys(concept.words).sort((a, b) => manifest.languages[a].name.localeCompare(manifest.languages[b].name, "en"));
  main.append(
    el("p", { class: "lead" }, `${corner.label}. Named by ${concept.named_by} of ${manifest.langs.length} languages in the index so far.`),
    el(
      "p",
      { class: "quiet" },
      `Words are ${JEV_NOTE}. A concept is a group of similar dictionary glosses, so its borders follow Wiktionary's English. Every word links to its dictionary entry.`,
    ),
    ...(concept.auto
      ? [el("p", { class: "thin-note" }, "This name is an auto-label: the concept's most typical gloss, not a reviewed name. Such groups can be loose.")]
      : []),
    ...concept.marks.filter((mark) => MARK_NOTES[mark]).map((mark) => el("p", { class: "quiet" }, MARK_NOTES[mark])),
    ...codes.map((code) => conceptLanguage(manifest, code, concept.words[code])),
    ...conceptAbsent(manifest, concept),
  );
}

/* Word library */

function libraryState() {
  const query = new URLSearchParams(location.search);
  return {
    q: (query.get("q") || "").trim(),
    lang: query.get("lang") || "",
    corner: query.get("corner") || "",
    sub: query.get("sub") || "",
    status: query.get("status") || "",
    uncertain: query.get("uncertain") === "1",
  };
}

function libraryUrl(state) {
  const params = {};
  for (const [name, value] of Object.entries(state)) if (value) params[name] = value === true ? "1" : value;
  return pageUrl("full-index.html", params);
}

function selectField(id, label, options, value) {
  const select = el(
    "select",
    { id, class: "index-select" },
    ...options.map(([optionValue, text]) => el("option", { value: optionValue }, text)),
  );
  select.value = value;
  return { select, field: el("label", { class: "index-field", for: id }, label, select) };
}

function rowFromLanguage(manifest, code, corner, row, uncertain) {
  const [word, gloss, status, how, sub, url, pos, variety, concepts, glossLang, jev] = row;
  return { code, word, gloss, corner, status, how, sub, url, pos, variety, concepts, glossLang, jev, uncertain };
}

async function languageRows(manifest, code, cornerIds, uncertain) {
  const info = manifest.languages[code];
  const wanted = uncertain ? ["uncertain"] : cornerIds;
  const lists = await Promise.all(
    wanted.flatMap((corner) =>
      Array.from({ length: info.files[corner] || 0 }, (_, part) =>
        loadIndexFile(manifest, `lang/${code}/w-${corner}-${part}.json`).then((rows) =>
          rows.map((row) => rowFromLanguage(manifest, code, uncertain ? "" : corner, row, uncertain)),
        ),
      ),
    ),
  );
  return lists.flat();
}

async function searchRows(manifest, query) {
  const bucket = String(fnvHash(searchKey(query)) % manifest.search_buckets).padStart(3, "0");
  let rows;
  try {
    rows = await loadIndexFile(manifest, `search/${bucket}.json`);
  } catch {
    return [];
  }
  const folded = foldText(query);
  return rows
    .filter((row) => foldText(row[1]).startsWith(folded))
    .map(([lang, word, gloss, corner, status, url, concept]) => ({
      code: manifest.langs[lang],
      word,
      gloss,
      corner: corner < 0 ? "" : manifest.corners[corner].id,
      status,
      how: null,
      sub: -1,
      url,
      pos: "",
      variety: null,
      concepts: concept ? [concept] : [],
      uncertain: corner < 0,
    }));
}

function libraryRow(manifest, subfields, conceptNames, row) {
  const info = manifest.languages[row.code];
  const tags = [
    el("span", { class: "form-tag" }, info.name),
    ...(row.uncertain ? [el("span", { class: "form-tag" }, "uncertain")] : []),
    ...(row.corner ? [el("span", { class: "form-tag" }, manifest.corners.find(({ id }) => id === row.corner).label)] : []),
    statusTag(manifest, row.status),
    ...(row.how !== null ? [el("span", { class: "form-tag" }, manifest.hows[row.how])] : []),
    ...(row.sub >= 0 ? [el("span", { class: "form-tag" }, subfields[row.sub].name)] : []),
    ...(row.variety ? [el("span", { class: "form-tag" }, row.variety)] : []),
  ];
  return el(
    "li",
    {},
    dictionaryLink(row.word, row.url, row.code),
    " ",
    ...tags.flatMap((tag) => [tag, " "]),
    el("span", { class: "index-gloss" }, `${row.pos ? `${row.pos}: ` : ""}${row.gloss}${row.glossLang ? ` (gloss in ${row.glossLang})` : ""}`),
    ...(row.concepts.length
      ? [
          el(
            "span",
            { class: "index-sub" },
            "Concept: ",
            ...row.concepts.flatMap((id, index) => {
              const known = conceptNames.get(id);
              return [...(index ? ["; "] : []), conceptRef(id, known ? known[1] : id, known ? known[2] : 0)];
            }),
          ),
        ]
      : []),
  );
}

function subfieldNote(manifest) {
  const jev = manifest.sub_sources.jev || 0;
  const total = Object.values(manifest.sub_sources).reduce((sum, count) => sum + count, 0);
  return `Subfield, form and status come from embeddings and rules${jev ? `, except the subfields of ${number(jev)} of ${number(total)} senses, which come from Jev` : ""}. Corners are ${JEV_NOTE}.`;
}

async function renderLibrary(manifest) {
  const main = document.getElementById("main");
  const state = libraryState();
  const [subfields, conceptList] = await Promise.all([loadIndexFile(manifest, "subfields.json"), loadConceptList(manifest)]);
  const conceptNames = new Map(conceptList.map((row) => [row[0], row]));
  const languages = manifest.langs.map((code) => [code, manifest.languages[code].name]).sort((a, b) => a[1].localeCompare(b[1], "en"));
  const lang = selectField("filter-lang", "Language", [["", "All languages"], ...languages], state.lang);
  const corner = selectField("filter-corner", "Corner", [["", "All corners"], ...manifest.corners.map(({ id, label }) => [id, label])], state.corner);
  const subOptions = () => [["", "All subfields"], ...subfields.map((sub, index) => [sub, index]).filter(([sub]) => !corner.select.value || sub.corner === corner.select.value).map(([sub, index]) => [String(index), sub.name])];
  const sub = selectField("filter-sub", "Subfield", subOptions(), state.sub);
  const status = selectField("filter-status", "Status", [["", "All statuses"], ...manifest.statuses.map((name, index) => [String(index), name])], state.status);
  const search = el("input", { id: "filter-q", class: "index-select", type: "search", autocomplete: "off", placeholder: "word or meaning" });
  search.value = state.q;
  const uncertain = el("input", { id: "filter-uncertain", type: "checkbox" });
  uncertain.checked = state.uncertain;
  const results = el("div", { id: "library-results", "aria-live": "polite" });
  let run = 0;

  const read = () => ({
    q: search.value.trim(),
    lang: lang.select.value,
    corner: corner.select.value,
    sub: sub.select.value,
    status: status.select.value,
    uncertain: uncertain.checked,
  });

  async function show() {
    const now = read();
    const mine = ++run;
    history.replaceState(null, "", libraryUrl(now));
    results.replaceChildren(el("p", { class: "quiet" }, "Loading…"));
    const folded = foldText(now.q);
    const corners = now.corner ? [now.corner] : manifest.corners.map(({ id }) => id);
    let rows = [];
    let hint = "";
    if (now.lang) {
      rows = await languageRows(manifest, now.lang, corners, now.uncertain);
    } else if (searchKey(now.q).length >= 2 || (now.q && searchKey(now.q).codePointAt(0) >= 0x2e80)) {
      rows = (await searchRows(manifest, now.q)).filter((row) => row.uncertain === now.uncertain);
      hint = "Across all languages the search looks at the start of headwords. Pick a language to search meanings too.";
    } else {
      hint = "Pick a language, or type at least two letters, to see words.";
    }
    if (mine !== run) return;
    rows = rows.filter(
      (row) =>
        (!folded || foldText(row.word).includes(folded) || (now.lang && foldText(row.gloss || "").includes(folded))) &&
        (!now.corner || row.uncertain || row.corner === now.corner) &&
        (!now.status || row.status === Number(now.status)) &&
        (!now.sub || row.sub === Number(now.sub) || (!now.lang && row.sub < 0)),
    );
    const concepts = conceptList
      .filter(
        (row) =>
          (now.q || now.corner || now.sub) &&
          (!folded || foldText(row[1]).includes(folded)) &&
          (!now.corner || row[0].startsWith(`${now.corner}-`)) &&
          (!now.sub || row[4] === Number(now.sub)),
      )
      .sort((a, b) => b[3] - a[3]);
    const words = el("ul", { class: "index-list" });
    let shown = 0;
    const more = el("button", { type: "button", class: "index-button" }, "Show more");
    const addPage = () => {
      words.append(...rows.slice(shown, shown + PAGE_SIZE).map((row) => libraryRow(manifest, subfields, conceptNames, row)));
      shown = Math.min(rows.length, shown + PAGE_SIZE);
      more.hidden = shown >= rows.length;
    };
    more.addEventListener("click", addPage);
    addPage();
    results.replaceChildren(
      ...(concepts.length
        ? [
            el("h2", {}, `Concepts (${number(concepts.length)})`),
            el(
              "ul",
              { class: "index-list" },
              ...concepts.slice(0, 30).map((row) =>
                el("li", {}, conceptRef(row[0], row[1], row[2]), el("span", { class: "index-sub" }, `Named by ${row[3]} of ${manifest.langs.length} languages so far`)),
              ),
            ),
          ]
        : []),
      el("h2", {}, `Words (${number(rows.length)})`),
      ...(hint ? [el("p", { class: "quiet" }, hint)] : []),
      ...(now.uncertain ? [el("p", { class: "quiet" }, "Uncertain senses: Jev wasn't confident enough. They aren't guessed, and they stay out of the concepts and corners.")] : []),
      words,
      more,
    );
  }

  corner.select.addEventListener("change", () => {
    sub.select.replaceChildren(...subOptions().map(([value, text]) => el("option", { value }, text)));
    sub.select.value = "";
    show();
  });
  for (const control of [lang.select, sub.select, status.select, uncertain]) control.addEventListener("change", show);
  const form = el(
    "form",
    { class: "index-filters", role: "search" },
    el("label", { class: "index-field", for: "filter-q" }, "Search", search),
    lang.field,
    corner.field,
    sub.field,
    status.field,
    el("label", { class: "index-check", for: "filter-uncertain" }, uncertain, " Show uncertain senses instead"),
    el("button", { type: "submit", class: "index-button" }, "Show"),
  );
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    show();
  });
  main.append(
    el(
      "p",
      { class: "lead" },
      `${number(manifest.totals.library_rows)} senses from ${manifest.langs.length} languages, each linked to its dictionary entry. ${manifest.totals.not_classified ? `${number(manifest.totals.classified)} of ${number(manifest.totals.candidates)} candidates are classified so far.` : `All ${number(manifest.totals.candidates)} candidates are classified.`}`,
    ),
    el("p", { class: "quiet" }, subfieldNote(manifest)),
    form,
    results,
  );
  await show();
}

/* Compare on the index */

function indexSelection(manifest) {
  const asked = param("index").split(",").map((code) => code.trim().toLowerCase()).filter(Boolean);
  return [...new Set(asked)].filter((code) => Object.hasOwn(manifest.languages, code)).slice(0, MAX_PICKS);
}

function indexCompareTable(manifest, codes) {
  const infos = codes.map((code) => manifest.languages[code]);
  return el(
    "div",
    { class: "scroll-x", tabindex: "0", role: "region", "aria-label": "Index concepts per corner" },
    el(
      "table",
      { class: "index-table" },
      el("caption", {}, "Index concepts named per corner"),
      el(
        "thead",
        {},
        el(
          "tr",
          {},
          el("th", { scope: "col" }, "Corner"),
          ...infos.map((info) => el("th", { scope: "col" }, info.name, el("br", {}), gradeBadge(info))),
        ),
      ),
      el(
        "tbody",
        {},
        ...manifest.corners.map((corner) =>
          el(
            "tr",
            {},
            el("th", { scope: "row" }, corner.label),
            ...infos.map((info) => el("td", {}, `${number(info.corners[corner.id])} of ${number(corner.total)}`)),
          ),
        ),
        el(
          "tr",
          {},
          el("th", { scope: "row" }, "Candidates classified"),
          ...infos.map((info) => el("td", {}, percent(info.classified, info.candidates))),
        ),
      ),
    ),
  );
}

function sharedConceptRows(manifest, codes, named, conceptNames, ids) {
  return el(
    "div",
    { class: "scroll-x", tabindex: "0", role: "region", "aria-label": "Concepts and each language's word" },
    el(
      "table",
      { class: "index-table" },
      el(
        "thead",
        {},
        el("tr", {}, el("th", { scope: "col" }, "Concept"), ...codes.map((code) => el("th", { scope: "col" }, manifest.languages[code].name))),
      ),
      el(
        "tbody",
        {},
        ...ids.map((id) => {
          const known = conceptNames.get(id);
          return el(
            "tr",
            {},
            el("th", { scope: "row" }, conceptRef(id, known[1], known[2])),
            ...codes.map((code, index) => {
              const word = named[index][id];
              return el("td", {}, ...(word ? [dictionaryLink(word[0], word[2], code)] : ["no word shown"]));
            }),
          );
        }),
      ),
    ),
  );
}

async function renderIndexComparison(box, manifest, codes) {
  if (codes.length < 2) {
    box.replaceChildren(el("p", { class: "quiet" }, "Pick at least two languages."));
    return;
  }
  box.replaceChildren(indexCompareTable(manifest, codes), el("p", { class: "quiet" }, "Loading the concepts…"));
  const [conceptList, ...named] = await Promise.all([
    loadConceptList(manifest),
    ...codes.map((code) => loadIndexFile(manifest, `lang/${code}/named.json`)),
  ]);
  const conceptNames = new Map(conceptList.map((row) => [row[0], row]));
  const byReach = (a, b) => conceptNames.get(b)[3] - conceptNames.get(a)[3];
  const all = Object.keys(named[0]).filter((id) => named.every((list) => id in list)).sort(byReach);
  const sections = codes.map((code, index) => {
    const only = Object.keys(named[index]).filter((id) => named.every((list, other) => other === index || !(id in list))).sort(byReach);
    return el(
      "details",
      { class: "index-details" },
      el("summary", {}, `Only ${manifest.languages[code].name} of these so far: ${number(only.length)}`),
      el(
        "ul",
        { class: "index-list" },
        ...only.slice(0, 25).map((id) =>
          el("li", {}, dictionaryLink(named[index][id][0], named[index][id][2], code), " ", conceptRef(id, conceptNames.get(id)[1], conceptNames.get(id)[2])),
        ),
      ),
    );
  });
  box.replaceChildren(
    indexCompareTable(manifest, codes),
    el(
      "p",
      { class: "quiet" },
      `The numbers depend on each dictionary's size and glosses, so read them with the evidence grades. All words are ${JEV_NOTE}, and a word not shown may simply be absent from the dictionary, uncertain, or in a gloss the concepts can't place.`,
    ),
    el("h3", {}, `Named by all of them: ${number(all.length)}`),
    sharedConceptRows(manifest, codes, named, conceptNames, all.slice(0, 30)),
    ...sections,
  );
}

async function indexCompareSection(main) {
  const manifest = await loadManifest();
  const box = el("div", {});
  const picks = indexSelection(manifest);
  const languages = manifest.langs.map((code) => [code, manifest.languages[code].name]).sort((a, b) => a[1].localeCompare(b[1], "en"));
  const fields = [0, 1, 2].map((slot) =>
    selectField(`index-pick-${slot}`, `Language ${slot + 1}`, [["", slot < 2 ? "Choose" : "None"], ...languages], picks[slot] || ""),
  );
  const update = () => {
    const codes = [...new Set(fields.map(({ select }) => select.value).filter(Boolean))];
    const url = new URL(location.href);
    if (codes.length) url.searchParams.set("index", codes.join(","));
    else url.searchParams.delete("index");
    history.replaceState(null, "", url);
    return renderIndexComparison(box, manifest, codes);
  };
  fields.forEach(({ select }) => select.addEventListener("change", update));
  main.append(
    el("h2", { id: "full-index" }, "Compare on the full index"),
    el("p", {}, `Any two or three of the ${manifest.langs.length} languages, side by side. The address holds your selection.`),
    el("div", { class: "index-filters" }, ...fields.map(({ field }) => field)),
    box,
  );
  await renderIndexComparison(box, manifest, picks);
}

/* Methods */

// A paragraph of the Methods page: text with [label](url) links.
function linkedText(tag, text) {
  const node = el(tag, {});
  let at = 0;
  for (const match of text.matchAll(/\[([^\]]+)\]\((https:[^)]+)\)/g)) {
    node.append(text.slice(at, match.index), el("a", { href: match[2] }, match[1]));
    at = match.index + match[0].length;
  }
  node.append(text.slice(at));
  return node;
}

async function renderMethods(manifest) {
  const box = document.getElementById("index-methods");
  const m = await loadIndexFile(manifest, "methods.json");
  const t = m.totals;
  const f = m.facts;
  const q = m.qa;
  const line = (ok, n) => `${number(ok)} of ${number(n)} (${percent(ok, n)})`;
  const head = (text, id) => el("h3", id ? { id } : {}, text);
  const p = (text) => linkedText("p", text);
  const list = (...items) => el("ul", {}, ...items.map((text) => linkedText("li", text)));
  const conceptQa = q.concepts;
  const coverage = el(
    "div",
    { class: "scroll-x", tabindex: "0", role: "region", "aria-label": "Coverage per language" },
    el(
      "table",
      { class: "index-table" },
      el("caption", {}, "Coverage per language"),
      el(
        "thead",
        {},
        el("tr", {}, ...["Language", "Senses scanned", "Candidates", "Classified", "In scope", "Uncertain", "Not classified yet", "Sample precision", "Grade"].map((text) => el("th", { scope: "col" }, text))),
      ),
      el(
        "tbody",
        {},
        ...manifest.langs.map((code) => {
          const i = manifest.languages[code];
          return el(
            "tr",
            {},
            el("th", { scope: "row" }, i.name),
            ...[i.senses, i.candidates, i.classified, i.in_scope, i.uncertain, i.not_classified].map((value) => el("td", {}, number(value))),
            el("td", {}, `${Math.round(i.precision * 100)}%`),
            el("td", {}, gradeBadge(i)),
          );
        }),
      ),
    ),
  );
  box.append(
    el("h2", { id: "full-index" }, "The full index (experimental)"),
    p(`The pilot above checks hand-picked concepts. The full index reads whole dictionaries of ${t.languages} languages and finds concepts bottom-up, so no single language's words shape the list. German is the one reviewed language. Everything else in the index, German's index view included, is ${JEV_NOTE}. The sample was checked by Claude, not by a person, and no linguist or native speaker has checked any of it.`),
    p("A word absent from a dictionary doesn't mean the language lacks it. The index can only show what its dictionaries state, and its concepts hold only senses with English glosses."),
    head("Sources and licences"),
    p("The index data is shared under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), with attribution to Wiktionary and its authors. Each word links to its entry, where they are credited."),
    list(...f.sources.map((s) => `[${s.name}](${s.url}): ${s.licence}. ${s.use}`)),
    list(...f.not_used),
    head("How it was built"),
    el(
      "ol",
      {},
      ...[
        `Download and normalise. ${number(t.entries)} dictionary entries and ${number(t.senses)} senses were scanned, from the English edition of Wiktionary and, where an extract exists, the language's own edition.`,
        `Retrieval. The English glosses were embedded with ${f.embedding_model} and scored against seed descriptions and keyword lists, which gave ${number(t.candidates)} candidates. Recall probe: ${f.recall_probe.retrieved} of the ${f.recall_probe.found_in_tables} probe words found in the tables were retrieved (${f.recall_probe.words} words in the probe).`,
        `Triage by Jev (${m.model}). Accuracy against Claude's labels on ${f.pilot.items} items, with a margin of about ${f.pilot.margin_points} points: ${f.pilot.layout_used_headline}% on scope and corner in the layout actually used (${f.pilot.layout_used_items_per_request} items per request), ${f.pilot.all_fields_headline}% at ${f.pilot.all_fields_items_per_request} items per request with all fields. The best text model reached ${f.pilot.best_text_model_headline}%. The labeller was ${f.pilot.labeller}, not a human.`,
        `Thresholds, from data/jev_thresholds.yaml: a sense is out of scope when P(out of scope) is at least ${m.thresholds.out_of_scope_p}${m.thresholds.out_must_lead ? " and also beats every corner" : ""}; below a corner confidence of ${m.thresholds.corner_confidence} it is “uncertain”.`,
        `Uncertain senses (${number(t.uncertain)}) are not guessed. They stay out of the concepts and weren't sent to a text model, because of the cost. You can list them in the full index.`,
        `Concepts. Gloss parts were clustered within each corner, with each language's weight capped. A text model (${f.naming_model}) named the clusters it was shown: the concept names come from an LLM and are labels, not sources.`,
        ...(m.refresh
          ? [`More senses. The first ${number(m.refresh.concepts_before)} concepts came from the part classified first, the senses with the highest retrieval scores. Later senses joined a concept when one of their English gloss parts was already in it. The ${number(m.refresh.senses_fitting_no_cluster)} that fitted no cluster were clustered the same way, which gave ${number(m.refresh.concepts_new)} new concepts, and all earlier concept ids stayed.`]
          : []),
        "Form, status and subfield come from rules and embeddings, not from Jev, unless the data says so; see the accuracy below.",
      ].map((text) => linkedText("li", text)),
    ),
    ...(m.sub_sources.jev ? [p(`Subfields of ${number(m.sub_sources.jev)} senses come from Jev, which reached ${f.pilot.jev_subfield_on_pilot}% on the pilot.`)] : []),
    head("Measured accuracy"),
    list(
      `Corner, pooled over all languages: ${line(q.pool.main, q.pool.n)} agree with the reviewer's first choice, ${line(q.pool.any, q.pool.n)} are at least defensible.`,
      `Status from rules: ${line(q.status.ok, q.status.n)} defensible. Most senses count as “everyday”, which really means the dictionary gave no usable label.`,
      `Form from rules: ${line(q.form.ok, q.form.n)} defensible, and ${line(q.how.ok, q.how.n)} for the form shown in concepts, which also uses dictionary labels and etymologies. Languages that write compounds solid do worst.`,
      `Subfield from embeddings: ${line(q.subfield.ok, q.subfield.n)} fit.`,
      `Concepts: of ${conceptQa["reviewed/y"] + conceptQa["reviewed/p"] + conceptQa["reviewed/n"]} sampled with a reviewed name, ${conceptQa["reviewed/y"]} clearly hold together; of ${conceptQa["unreviewed/y"] + conceptQa["unreviewed/p"] + conceptQa["unreviewed/n"]} sampled with an auto-label, ${conceptQa["unreviewed/y"]} do.`,
      ...(m.refresh
        ? [`These figures come from the part classified first, the senses retrieval ranked highest. A later check of ${m.refresh.review.n} senses classified afterwards, in the ${m.refresh.review.languages} languages that had any, found ${line(m.refresh.review.first, m.refresh.review.n)} on the reviewer's first-choice corner, ${line(m.refresh.review.defensible, m.refresh.review.n)} at least defensible, and ${line(m.refresh.review.subfield, m.refresh.review.n)} with a fitting subfield. Of the ${m.refresh.review.placed} of them in a concept, ${m.refresh.review.concept_ok} sit in a fitting one. That sample is small, wasn't blind, and is pooled, so it gives no figure per language: the sample precision in the table below is the earlier one, and a grade that rests on it may be too kind to the later senses.`]
        : []),
      "The reviewer was Claude, which also wrote the rubric, so this is a self-review: a consistency check against the dictionary text, not independent validation.",
    ),
    head("Coverage"),
    coverage,
    p(`Evidence grades: ${["strong", "moderate", "thin"].map((grade) => `${t.grades[grade] || 0} ${grade}`).join(", ")}. Strong needs enough in-scope senses, a good sample precision and at least a quarter of the candidates classified. Thin means a small dictionary or a weak sample.`),
    head(t.not_classified ? "What is not classified yet" : "What the index leaves out"),
    ...(t.not_classified
      ? [
    p(`Because of the budget, ${number(t.not_classified)} of ${number(t.candidates)} candidates (${percent(t.not_classified, t.candidates)}) have not been read by Jev: each language was capped at ${number(m.cap)} senses, so the large dictionaries are only partly done. In-scope counts of large languages reflect that cap and can't be compared. So a gap on a profile is checked with the vectors: if unclassified candidates of that language lie close to the concept, it reads “may be in the part not classified yet”. That check is an embedding estimate, and it can't see senses glossed in another language than English. A gap is a concept more than half the languages name; a give is a concept at most three languages name.`),
        ]
      : [
          p(`All ${number(t.candidates)} candidates have been read by Jev. That leaves ${number(t.uncertain)} uncertain senses, kept out of the concepts, and ${number(t.out_of_scope)} judged out of scope. ${number(t.in_scope)} senses are in scope, but only senses with an English gloss can enter a concept: ${number(m.refresh ? m.refresh.native_unplaced : 0)} in-scope senses with a gloss in another language stay in the word library without a concept, which weighs most on languages with a large native-edition dictionary. ${number(m.refresh ? m.refresh.not_placed - m.refresh.native_unplaced : 0)} more have a gloss that fell in no selected cluster. On a profile, each gap is checked with the vectors for uncertain or out-of-scope senses close to the concept. That check is an embedding estimate, and it can't see senses glossed in another language than English. A gap is a concept more than half the languages name; a give is a concept at most three languages name.`),
        ]),
    head("Auto-labels", "auto-labels"),
    p(`${number(t.selected_clusters)} clusters were selected for naming, and the budget reached ${number(t.clusters_named)} of them. Every selected cluster is on the site unless the namer called it mixed (${number(t.clusters_left_out_mixed)} left out). ${number(t.auto_labels)} of the ${number(t.concepts)} concepts have no reviewed name and take their most typical gloss as a name instead, marked “auto-label” wherever they appear. They are often loose groups. ${number(t.clusters_one_word)} clusters holding a single word weren't selected and are not shown as concepts.`),
    ...(t.glosses_reworded || t.headwords_reworded
      ? [p(`In ${number(t.glosses_reworded + t.headwords_reworded)} places the site's text rule replaced one word of a dictionary gloss with “absent”. The linked entry has the original wording.`)]
      : []),
    p(`Language model spending so far: USD ${t.spent_usd.toFixed(2)}.`),
  );
}

const pages = {
  start(manifest) {
    renderStart(manifest);
  },

  "concept-index"(manifest) {
    return renderConceptIndex(manifest);
  },

  "full-index"(manifest) {
    return renderLibrary(manifest);
  },

  methods(manifest) {
    return renderMethods(manifest);
  },

  async language(data) {
    const main = document.getElementById("main");
    const title = document.getElementById("profile-title");
    const code = param("code").trim().toLowerCase();

    // Object.hasOwn, so that ?code=constructor is an unknown code as well.
    if (!Object.hasOwn(data.languages, code)) {
      const asked = param("code");
      title.textContent = asked ? "We don't know this language yet" : "Choose a language";
      document.title = `${title.textContent} · Languages`;
      main.append(
        el(
          "p",
          { class: "lead" },
          asked
            ? `There is no profile for the code “${asked}”. These are the languages we have so far:`
            : "Pick one of the languages we have so far:",
        ),
        indexLanguageLinks(await loadManifest()),
      );
      return;
    }

    const language = data.languages[code];
    title.textContent = language.language;
    document.title = `${language.language} · Languages`;

    main.append(profileTabs(code, "curated", language.reviewed));
    main.append(el("p", { class: "review-status" }, reviewText(language)));

    if (filled(language.notes)) {
      main.append(el("p", { class: "language-note" }, language.notes));
    }

    main.append(
      scoreSection(data, language),
      ...gapsSection(data, language),
      ...givesSection(data, language),
      ...rivalrySection(data, language),
      ...whereItLivesSection(language),
      ...biographiesSection(language),
      ...reclaimableSection(language),
      el("h2", {}, "Words"),
      ...wordCardSections(data, language),
    );

    const word = param("word").trim().toLowerCase();
    if (word) openSharedCard(`word-${word}`, title);
  },

  biography(data) {
    const main = document.getElementById("main");
    const title = document.getElementById("biography-title");
    const code = param("lang").trim().toLowerCase();
    const id = param("id").trim().toLowerCase();

    // Object.hasOwn, so that ?id=constructor is an unknown id as well.
    const language = Object.hasOwn(data.languages, code) ? data.languages[code] : null;
    const biographies = language ? language.biographies || {} : {};
    if (!Object.hasOwn(biographies, id)) {
      const asked = param("id") || param("lang");
      title.textContent = asked ? "We don't have this biography yet" : "Choose a word biography";
      document.title = `${title.textContent} · Languages`;
      main.append(el("p", { class: "lead" }, "These are the word biographies we have so far:"), biographyLinks(data));
      return;
    }

    const biography = biographies[id];
    title.textContent = biography.headword;
    title.lang = language.code;
    document.title = `${biography.headword} · Languages`;
    main.append(...biographyPage(language, biography));
  },

  concept(data) {
    const main = document.getElementById("main");
    const title = document.getElementById("concept-title");
    const asked = param("id");
    const concept = findConcept(data, asked.trim().toLowerCase());

    if (!concept) {
      title.textContent = asked ? "We don't know this concept yet" : "Choose a concept";
      document.title = `${title.textContent} · Languages`;
      main.append(
        el(
          "p",
          { class: "lead" },
          asked
            ? `There is no concept with the id “${asked}”. These are the concepts we have so far:`
            : "Pick one of the concepts we have so far:",
        ),
        ...conceptLinks(data),
      );
      return;
    }

    title.textContent = concept.meaning;
    document.title = `${concept.meaning} · Languages`;

    main.append(
      el(
        "p",
        { class: "lead" },
        concept.kind === "rivalry"
          ? "Rivalry word: shown on each profile, counted in no corner."
          : `Corner: ${cornerLabel(concept.corner)}`,
      ),
      ...homeLanguageNote(data, concept),
      dotRow(data, concept),
      dotLegend(),
      el(
        "p",
        { class: "quiet" },
        "A dot shows the form. What a form earns depends on its status, so each entry says what it counts for. “Not found” describes the references checked so far. It doesn't mean the language lacks the concept.",
      ),
      el("h2", {}, "Each language's entry"),
      el(
        "div",
        { class: "word-cards" },
        ...languageList(data).map((language) =>
          entryCard(data, language, findEntry(language, concept.id)),
        ),
      ),
    );

    const code = param("lang").trim().toLowerCase();
    if (code) openSharedCard(`entry-${code}`, title);
  },

  compare(data) {
    const main = document.getElementById("main");
    const selection = readSelection(data, location.search);
    const notes = el("div", {}, ...selection.notes.map((note) => el("p", { role: "status" }, note)));
    const results = el("div", {});

    const picker = comparePicker(data, selection, () => {
      notes.replaceChildren();
      history.replaceState(null, "", selectionUrl(selection));
      renderComparison(results, data, selection);
    });

    main.append(
      picker,
      el("p", { class: "quiet" }, "The address of this page holds your selection, so you can share it."),
      notes,
      results,
    );
    renderComparison(results, data, selection);
    return indexCompareSection(main);
  },

  contribute(data) {
    const form = document.getElementById("contribute-form");
    const language = document.getElementById("contribute-language");
    const concept = document.getElementById("contribute-concept");
    const suggestion = document.getElementById("contribute-suggestion");
    const audio = document.getElementById("contribute-audio");
    const name = document.getElementById("contribute-name");
    const status = document.getElementById("contribute-status");

    language.append(...languageOptions(data));
    concept.append(...conceptOptions(data));

    // An offer of audio needs no written suggestion.
    audio.addEventListener("change", () => {
      suggestion.required = !audio.checked;
    });

    form.addEventListener("submit", (event) => {
      event.preventDefault();

      // Spaces alone pass the browser's check, so clear them and ask again.
      if (!suggestion.value.trim()) suggestion.value = "";
      if (!form.reportValidity()) return;

      const url = contributeMailto({
        language: language.value,
        concept: concept.value,
        suggestion: suggestion.value.trim(),
        audio: audio.checked,
        name: name.value.trim(),
      });

      status.replaceChildren(
        "Your mail app should open now. Check the message and press send. If nothing opened, ",
        el("a", { href: url }, "try this link"),
        ` or write to ${CONTACT_EMAIL}.`,
      );
      location.href = url;
    });

    form.hidden = false;
  },
};

function showLoadError() {
  document
    .getElementById("main")
    .append(
      el(
        "p",
        { role: "alert" },
        "The language data could not be loaded. Please reload the page to try again.",
      ),
    );
}

async function start() {
  renderHeader();
  renderFooter();

  const name = document.body.dataset.page;
  const page = pages[name];
  if (!page) return;

  try {
    if (name === "language") {
      const code = param("code").trim().toLowerCase();
      const manifest = await loadManifest();
      if (Object.hasOwn(manifest.languages, code) && (!manifest.languages[code].pilot || param("view") === "index")) {
        await indexProfilePage(manifest, code);
        return;
      }
    }
    await page(INDEX_ONLY_PAGES.has(name) ? await loadManifest() : await loadData());
  } catch (error) {
    console.error(error);
    showLoadError();
  }
}

start();
