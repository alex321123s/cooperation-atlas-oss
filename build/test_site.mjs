// Renders the pages against site/data.json with a small stand-in for the DOM, since the site has no
// browser tests. Run with: node build/test_site.mjs (build/test_build.py runs it too).
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const SITE = join(dirname(fileURLToPath(import.meta.url)), "..", "site");
const script = readFileSync(join(SITE, "app.js"), "utf8");
const data = JSON.parse(readFileSync(join(SITE, "data.json"), "utf8"));
const ORIGIN = "http://test.invalid/";

class Node_ {
  constructor(tag) {
    this.tag = tag;
    this.children = [];
    this.attributes = {};
    this.listeners = {};
    this.classList = { add() {} };
    this.dataset = {};
  }
  setAttribute(name, value) {
    this.attributes[name] = String(value);
  }
  getAttribute(name) {
    return this.attributes[name];
  }
  append(...items) {
    for (const item of items) {
      if (item === undefined || item === null) throw new Error(`append got ${item} in <${this.tag}>`);
      this.children.push(item);
    }
  }
  before() {}
  after() {}
  focus() {}
  scrollIntoView() {}
  replaceChildren(...items) {
    this.children = [];
    this.append(...items);
  }
  set textContent(value) {
    this.children = [String(value)];
  }
  get textContent() {
    return this.children.map((child) => (typeof child === "string" ? child : child.textContent)).join("");
  }
  addEventListener(type, listener) {
    this.listeners[type] = listener;
  }
  click() {
    this.listeners.click();
  }
  *walk() {
    yield this;
    for (const child of this.children) if (typeof child !== "string") yield* child.walk();
  }
  all(test) {
    return [...this.walk()].filter(test);
  }
  byClass(name) {
    return this.all((node) => (node.attributes.class || "").split(" ").includes(name));
  }
  byTag(tag) {
    return this.all((node) => node.tag === tag);
  }
  querySelector(selector) {
    return this.byClass(selector.slice(1))[0] || null;
  }
}

let fetches = 0;

async function render(file, page, search, ids) {
  const nodes = Object.fromEntries(["main", "site-header", "site-footer", ...ids].map((id) => [id, new Node_("div")]));
  const main = nodes.main;
  for (const id of ids) main.append(nodes[id]);
  const body = new Node_("body");
  body.dataset.page = page;
  const document = {
    title: "",
    body,
    currentScript: { src: `${ORIGIN}app.js` },
    createElement: (tag) => new Node_(tag),
    createElementNS: (ns, tag) => new Node_(tag),
    getElementById: (id) => nodes[id] || main.all((node) => node.attributes.id === id)[0] || null,
  };
  const context = vm.createContext({
    document,
    URL,
    URLSearchParams,
    console,
    location: { search, pathname: `/${file}` },
    history: { replaceState() {} },
    navigator: {},
    fetch: async (url) => {
      fetches += 1;
      const path = new URL(url, ORIGIN).pathname;
      if (!path.startsWith("/index-data/")) return { ok: true, json: async () => structuredClone(data) };
      const file = join(SITE, path);
      if (!existsSync(file)) return { ok: false, status: 404 };
      return { ok: true, json: async () => JSON.parse(readFileSync(file, "utf8")) };
    },
  });
  vm.runInContext(script, context);
  let seen = -1;
  while (seen !== fetches) {
    seen = fetches;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  await new Promise((resolve) => setTimeout(resolve, 15));
  assert.ok(!main.textContent.includes("could not be loaded"), `${file}${search} failed to render`);
  assert.ok(!/undefined|\bnull\b|NaN/.test(main.textContent), `${file}${search} shows a stray value`);
  assert.ok(!/missing/i.test(main.textContent), `${file}${search} says the banned word`);
  return main;
}

const profile = (code) => render("language.html", "language", `?code=${code}`, ["profile-title"]);
const headings = (main, tag) => main.byTag(tag).map((node) => node.textContent);

// German profile
const de = await profile("de");
for (const title of ["How German names cooperation", "Gaps", "Gives", "Rivalry words", "Where German cooperation lives", "Word biographies", "Reclaimable words"]) {
  assert.ok(headings(de, "h2").includes(title), title);
}
const corners = de.byClass("corner-button");
assert.equal(corners.length, 6);
for (const [index, id] of data.corners.entries()) {
  const corner = data.languages.de.corners[id];
  assert.ok(corners[index].textContent.includes(corner.summary), id);
  assert.match(corners[index].byClass("corner-breakdown")[0].textContent, /\d+ /);
}
assert.deepEqual(de.byClass("hex-count").map((node) => node.textContent)[0], `${data.languages.de.corners.community.named} of ${data.languages.de.corners.community.possible}`);

// Clicking a corner, by button or on the hexagon, lists what was counted, home concepts marked.
corners[0].click();
const rows = de.byClass("counted-row");
const community = data.languages.de.corners.community;
assert.equal(rows.length, community.counted.length + community.home.length);
assert.ok(rows.some((row) => row.textContent.includes("home concept, not counted")));
assert.ok(rows.some((row) => row.byClass("status-badge").length > 0));
assert.equal(corners[0].getAttribute("aria-expanded"), "true");
const hexCorners = de.byClass("hex-corner");
assert.equal(hexCorners[0].getAttribute("aria-expanded"), "true");
hexCorners[1].click();
assert.equal(corners[0].getAttribute("aria-expanded"), "false");
assert.equal(corners[1].getAttribute("aria-expanded"), "true");
assert.equal(de.byClass("counted-row").length, data.languages.de.corners.relationships.counted.length);
hexCorners[1].click();
assert.equal(de.byClass("counted-row").length, 0);

// Gap cards
const cards = de.byClass("gap-card");
assert.equal(cards.length, data.languages.de.gaps.length);
for (const card of cards) assert.match(card.byTag("h3")[0].textContent, /^No positive everyday word for /);
const workDay = cards.find((card) => card.attributes.id === "gap-unpaid-community-work-day");
for (const word of ["Gemeinwerk", "Rama dama", "Subbotnik", "Hand- und Spanndienste", "Dreck-weg-Tag"]) {
  assert.ok(workDay.textContent.includes(word), word);
}
assert.ok(workDay.textContent.includes("No positive, everyday, nationwide noun in Germany"));

// Gives, loaded words, biographies, reclaimable words
for (const title of ["Institution words", "Regional words", "New coinages"]) {
  assert.ok(headings(de, "h3").includes(title), title);
}
assert.ok(de.textContent.includes("Solawi"));
assert.ok(de.byClass("loaded-warning").length >= 5);
const links = de.byTag("a").map((node) => node.attributes.href || "");
for (const id of Object.keys(data.languages.de.biographies)) {
  assert.ok(links.includes(`${ORIGIN}biography.html?lang=de&id=${id}`), id);
}
for (const item of data.languages.de.reclaimable.items) {
  assert.ok(de.all((node) => node.attributes.id === `reclaimable-${item.id}`).length === 1, item.id);
}

// Other profiles
for (const code of ["en", "qu", "vi"]) {
  const main = await profile(code);
  assert.ok(main.textContent.includes("not yet reviewed"), code);
  assert.ok(headings(main, "h2").includes("Rivalry words"), code);
  assert.equal(main.byClass("gap-card").length, 0, code);
  assert.ok(!headings(main, "h2").includes("Reclaimable words"), code);
  assert.equal(main.byClass("corner-button").length, 6, code);
}

// Concept pages, in every language's corner of the list
for (const { id } of data.concepts) {
  const main = await render("concept.html", "concept", `?id=${id}`, ["concept-title"]);
  assert.equal(main.byClass("dot-language").length, 4, id);
  assert.equal(main.all((node) => (node.attributes.id || "").startsWith("entry-")).length, 4, id);
}
const home = await render("concept.html", "concept", "?id=joy-at-misfortune", ["concept-title"]);
assert.ok(home.textContent.includes("Home concept of German"));
assert.ok(home.textContent.includes("home concept, not counted"));

// Compare: x of y instead of a bare number, and a note that the numbers aren't like for like
const compare = await render("compare.html", "compare", "?lang=de&lang=en", []);
assert.ok(compare.byClass("score-summary")[0].textContent.endsWith("concepts"));
assert.ok(compare.textContent.includes("not like for like"));
const group = await render("compare.html", "compare", "?group=major", []);
assert.ok(group.byClass("hex-count").length >= 12);
const three = await render("compare.html", "compare", "?lang=de&lang=en&lang=qu", []);
assert.ok(three.textContent.includes("Only in German"));
const notReviewed = await render("compare.html", "compare", "?lang=en&lang=vi", []);
assert.ok(!notReviewed.textContent.includes("not like for like"));

// Every biography still renders
for (const id of Object.keys(data.languages.de.biographies)) {
  await render("biography.html", "biography", `?lang=de&id=${id}`, ["biography-title"]);
}

// Full index: the start map, profiles, concept pages, library, compare, Methods
const manifest = JSON.parse(readFileSync(join(SITE, "index-data", "manifest.json"), "utf8"));
const JEV = "machine-classified with Jev, checked by sample";
const start = await render("index.html", "start", "", ["index-map"]);
assert.equal(start.byClass("grade").length, 26);
assert.equal(start.byTag("tr").length, 27);
for (const code of manifest.langs) {
  const info = manifest.languages[code];
  const search = info.pilot ? `?code=${code}&view=index` : `?code=${code}`;
  const main = await render("language.html", "language", search, ["profile-title"]);
  assert.ok(main.textContent.includes(JEV), code);
  assert.ok(main.textContent.includes(`How ${info.name} names cooperation`), code);
  assert.ok(headings(main, "h2").includes("Gaps") && headings(main, "h2").includes("Gives"), code);
  for (const paragraph of main.byTag("p")) assert.ok(!/\blacks?\b/.test(paragraph.textContent), code);
  if (info.thin) assert.ok(main.byClass("thin-note").length >= 3, code);
  assert.equal(main.byClass("profile-tab").length, info.pilot ? 2 : 0, code);
}
assert.equal(manifest.languages.de.reviewed, true);
assert.equal(manifest.langs.filter((code) => manifest.languages[code].reviewed).length, 1);
const list = Array.from({ length: manifest.concept_list_parts }, (_, n) => JSON.parse(readFileSync(join(SITE, "index-data", `concept-list-${n}.json`), "utf8"))).flat();
assert.equal(list.length, manifest.totals.concepts);
assert.equal(list.filter((row) => row[2]).length, manifest.totals.auto_labels);
assert.ok(list.every((row) => row[1].trim()));
for (const row of [list[0], list.find((item) => item[2]), list.find((item) => item[0].includes("-k")), list.at(-1)]) {
  const main = await render("concept-index.html", "concept-index", `?id=${row[0]}`, ["concept-title"]);
  assert.ok(main.textContent.includes(JEV), row[0]);
  assert.ok(main.byClass("index-word").length >= 1, row[0]);
  if (row[2]) assert.ok(main.textContent.includes("auto-label"), row[0]);
}
const unknownConcept = await render("concept-index.html", "concept-index", "?id=nature-99999", ["concept-title"]);
assert.ok(unknownConcept.textContent.includes("full index"));
const library = await render("full-index.html", "full-index", "?lang=sw&corner=family", []);
assert.ok(library.byClass("index-word").length > 0);
assert.ok(library.textContent.includes("embeddings and rules"));
const across = await render("full-index.html", "full-index", "?q=gemeinschaft", []);
assert.ok(across.byClass("index-word").length > 0);
const cjk = await render("full-index.html", "full-index", "?q=%E6%84%9B", []);
assert.ok(cjk.byClass("index-word").length > 0);
const sideBySide = await render("compare.html", "compare", "?lang=de&lang=en&index=fr,sw,iu", []);
assert.ok(sideBySide.textContent.includes("Compare on the full index"));
assert.ok(sideBySide.textContent.includes("thin evidence"));
assert.ok(sideBySide.textContent.includes("Named by all of them"));
const methods = await render("methods.html", "methods", "", ["index-methods"]);
for (const text of ["CC BY-SA 4.0", "195 of the 202", "81.5%", "83%", "82.5%", "Claude", "auto-label", "doesn't mean the language lacks it"]) {
  assert.ok(methods.textContent.includes(text), text);
}

console.log("site rendering: OK");
