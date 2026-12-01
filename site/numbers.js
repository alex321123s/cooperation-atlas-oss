/* Languages in numbers (numbers.html): the cooperation test, charts of the full index and of the
   reviewed core. Runs after app.js and uses its loaders and helpers: loadManifest, loadIndexFile,
   loadConceptList, loadData, el, svgEl, drawHexagon, seriesSwatch, gradeBadge, conceptRef,
   dictionaryLink, entryUrl, reviewText, cornerLabel, findConcept, findEntry, number, percent,
   pageUrl, shareClass and showLoadError. Every figure is worked out here from the files the other
   pages read, so this page follows the data whenever the index or data.json changes. The test's
   results come from index-data/hypothesis.json, which build/hypothesis/hypothesis.py writes under
   the rule in build/hypothesis/RULE.md. */

"use strict";

(() => {
  const $ = (id) => document.getElementById(id);
  const compactFormat = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
  const compact = (value) => compactFormat.format(value);
  const whole = (share) => `${Math.round(share * 100)}%`;
  const tenth = (share) => `${(share * 100).toFixed(1)}%`;
  const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
  // Index corner ids as the site's signs and colours know them.
  const sign = (id) => CORNER_ALIAS[id] || id;
  const themesOf = (manifest) => manifest.corners.filter((corner) => corner.id !== "rivalry");
  const TABS = ["hypothesis", "overview", "language", "core"];

  let manifest = null;
  const query = new URLSearchParams(location.search);
  const pair = { lang: query.get("lang") || "de", vs: query.get("vs") || "vi" };

  /* Drawing helpers */

  function tooltip(host) {
    const tip = el("div", { class: "num-tip", hidden: "" });
    host.append(tip);
    return {
      show(lines, x, y) {
        tip.replaceChildren(...lines.map((line, index) => el("div", { class: index ? "num-tip-row" : "num-tip-head" }, line)));
        tip.hidden = false;
        let left = x + 14;
        if (left + tip.offsetWidth > host.clientWidth) left = Math.max(0, x - tip.offsetWidth - 14);
        let top = y - tip.offsetHeight - 10;
        if (top < 0) top = y + 16;
        tip.style.left = `${left}px`;
        tip.style.top = `${top}px`;
      },
      hide() {
        tip.hidden = true;
      },
    };
  }

  function hover(node, tip, host, lines, y) {
    node.addEventListener("pointerenter", (event) => {
      const box = host.getBoundingClientRect();
      tip.show(lines(), event.clientX - box.left, y);
    });
    node.addEventListener("pointerleave", () => tip.hide());
  }

  // Charts are drawn at their box's width and drawn again when it changes,
  // which also draws the ones that were hidden in a closed tab.
  const charts = new Map();
  const watcher = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const chart = charts.get(entry.target);
      const width = Math.round(entry.contentRect.width);
      if (chart && width && Math.abs(width - chart.width) > 2) {
        chart.width = width;
        chart.draw();
      }
    }
  });

  function chart(host, draw) {
    if (!charts.has(host)) watcher.observe(host);
    charts.set(host, { draw, width: host.clientWidth });
    draw();
  }

  function canvas(host, width, height, label) {
    const svg = svgEl("svg", { class: "num-svg", viewBox: `0 0 ${width} ${height}`, width: "100%", role: "img", "aria-label": label });
    host.replaceChildren(svg);
    return svg;
  }

  function write(svg, x, y, content, attributes = {}) {
    const node = svgEl("text", { x, y, ...attributes }, String(content));
    svg.append(node);
    return node;
  }

  function measure(svg, content, attributes = {}) {
    const node = write(svg, 0, 0, content, attributes);
    const width = node.getComputedTextLength();
    node.remove();
    return width;
  }

  function bar(share) {
    const fill = el("i");
    fill.style.width = `${Math.max(0, Math.min(100, share * 100))}%`;
    return el("span", { class: "num-bar" }, fill);
  }

  // Rows of 100% bars, one per item, with the row names measured to fit.
  function rowBars(host, { rows, name, parts, right, title, rowHeight = 16, gap = 6, inside = false }) {
    const width = host.clientWidth;
    if (!width || !rows.length) return;
    const svg = canvas(host, width, rows.length * (rowHeight + gap) + 2, title);
    const left = Math.ceil(Math.max(...rows.map((row) => measure(svg, name(row), { class: "num-strong" })))) + 10;
    const rightWidth = right ? Math.ceil(Math.max(...rows.map((row) => measure(svg, right(row))))) + 10 : 0;
    const span = Math.max(10, width - left - rightWidth);
    const tip = tooltip(host);
    rows.forEach((row, index) => {
      const y = index * (rowHeight + gap) + 1;
      write(svg, left - 8, y + rowHeight / 2, name(row), { class: "num-strong", dy: "0.32em", "text-anchor": "end" });
      let at = 0;
      for (const part of parts(row)) {
        const x = left + at * span;
        at += part.share;
        const w = part.share * span - 2;
        if (w <= 0) continue;
        const rect = svgEl("rect", { class: part.cls, x: x.toFixed(1), y, width: Math.max(0.5, w).toFixed(1), height: rowHeight });
        hover(rect, tip, host, () => part.tip, y);
        svg.append(rect);
        if (inside) {
          const text = whole(part.share);
          if (measure(svg, text) + 8 <= w) {
            write(svg, x + w / 2, y + rowHeight / 2, text, { class: `on-${part.cls}`, dy: "0.32em", "text-anchor": "middle", "pointer-events": "none" });
          }
        }
      }
      if (right) write(svg, width - rightWidth + 8, y + rowHeight / 2, right(row), { dy: "0.32em" });
    });
  }

  function niceStep(raw) {
    const power = 10 ** Math.floor(Math.log10(raw));
    const unit = raw / power;
    return (unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 5 ? 5 : 10) * power;
  }

  // Names go where they fit without meeting a mark, another name or a taken box, in the order given.
  // A mark with no room for its name keeps it in the tooltip.
  function placeNames(svg, points, area, taken = []) {
    const boxes = points.map(({ px, py }) => ({ x0: px - 7, x1: px + 7, y0: py - 7, y1: py + 7 })).concat(taken);
    const clash = (b) =>
      b.x0 < area.x0 || b.x1 > area.x1 || b.y0 < area.y0 || b.y1 > area.y1 ||
      boxes.some((o) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0);
    for (const { name, px, py } of points) {
      const w = measure(svg, name);
      const h = 13;
      const tries = [
        { x: px + 9, y: py + 4, anchor: "start", box: { x0: px + 8, x1: px + 10 + w, y0: py - h / 2, y1: py + h / 2 } },
        { x: px - 9, y: py + 4, anchor: "end", box: { x0: px - 10 - w, x1: px - 8, y0: py - h / 2, y1: py + h / 2 } },
        { x: px, y: py - 10, anchor: "middle", box: { x0: px - w / 2 - 1, x1: px + w / 2 + 1, y0: py - 10 - h, y1: py - 8 } },
        { x: px, y: py + 19, anchor: "middle", box: { x0: px - w / 2 - 1, x1: px + w / 2 + 1, y0: py + 8, y1: py + 9 + h } },
        { x: px + 8, y: py - 7, anchor: "start", box: { x0: px + 7, x1: px + 9 + w, y0: py - 7 - h, y1: py - 5 } },
        { x: px + 8, y: py + 17, anchor: "start", box: { x0: px + 7, x1: px + 9 + w, y0: py + 17 - h, y1: py + 19 } },
        { x: px - 8, y: py - 7, anchor: "end", box: { x0: px - 9 - w, x1: px - 7, y0: py - 7 - h, y1: py - 5 } },
        { x: px - 8, y: py + 17, anchor: "end", box: { x0: px - 9 - w, x1: px - 7, y0: py + 17 - h, y1: py + 19 } },
      ];
      const spot = tries.find((t) => !clash(t.box));
      if (!spot) continue;
      boxes.push(spot.box);
      write(svg, spot.x, spot.y, name, { class: "num-name", "text-anchor": spot.anchor });
    }
  }

  // A hover ring and a hit circle larger than the mark, which shows the tooltip.
  function hoverTargets(svg, host) {
    const tip = tooltip(host);
    const ring = svgEl("circle", { class: "num-ring", r: 10, visibility: "hidden" });
    svg.append(ring);
    return (x, y, r, lines) => {
      const hit = svgEl("circle", { class: "num-hit", cx: x, cy: y, r });
      hit.addEventListener("pointerenter", () => {
        ring.setAttribute("cx", x);
        ring.setAttribute("cy", y);
        ring.setAttribute("visibility", "visible");
        tip.show(lines, x, y);
      });
      hit.addEventListener("pointerleave", () => {
        ring.setAttribute("visibility", "hidden");
        tip.hide();
      });
      svg.append(hit);
    };
  }

  function sizeFit() {
    const rows = manifest.langs.map((code) => manifest.languages[code]).filter((info) => info.senses > 0 && info.named_total > 0);
    const x = rows.map((info) => Math.log10(info.senses));
    const y = rows.map((info) => Math.log10(info.named_total));
    const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
    const mx = mean(x);
    const my = mean(y);
    let sxy = 0;
    let sxx = 0;
    let syy = 0;
    x.forEach((value, index) => {
      sxy += (value - mx) * (y[index] - my);
      sxx += (value - mx) ** 2;
      syy += (y[index] - my) ** 2;
    });
    return { r: sxy / Math.sqrt(sxx * syy), slope: sxy / sxx, intercept: my - (sxy / sxx) * mx };
  }

  // The share of a language's in-scope senses that stay out of the concepts because their gloss is not in English.
  function lostShare(code) {
    const info = manifest.languages[code];
    return info && info.in_scope ? whole(info.native_unplaced / info.in_scope) : "—";
  }

  /* All languages */

  function renderTiles() {
    const totals = manifest.totals;
    const rivalry = manifest.corners.find((corner) => corner.id === "rivalry");
    const set = (id, value) => { $(id).textContent = value; };
    set("num-langs", number(manifest.langs.length));
    set("num-r", sizeFit().r.toFixed(2));
    set("num-t-langs", number(manifest.langs.length));
    set("num-t-strong", number(totals.grades.strong || 0));
    set("num-t-moderate", number(totals.grades.moderate || 0));
    set("num-t-thin", number(totals.grades.thin || 0));
    set("num-t-concepts", number(totals.concepts));
    set("num-t-six", number(themesOf(manifest).reduce((sum, corner) => sum + corner.total, 0)));
    set("num-t-rivalry", number(rivalry ? rivalry.total : 0));
    set("num-t-senses", compact(totals.senses));
    set("num-t-entries", compact(totals.entries));
    set("num-t-all", number(totals.named_by_all));
    set("num-reach-all", number(totals.named_by_all));
    set("num-auto", number(totals.auto_labels));
  }

  function pairUrl(code) {
    const vs = code === pair.vs ? (code === "de" ? "vi" : "de") : pair.vs;
    return `${pageUrl("numbers.html", { lang: code, vs })}#language`;
  }

  function renderHeat() {
    const themes = themesOf(manifest);
    const rows = manifest.langs.map((code) => [code, manifest.languages[code]]).sort((a, b) => b[1].named_total - a[1].named_total);
    const largest = Math.max(...rows.flatMap(([, info]) => themes.map((corner) => info.corners[corner.id] / corner.total)));
    $("num-heat-body").replaceChildren(
      ...rows.map(([code, info]) =>
        el(
          "tr",
          {},
          el(
            "th",
            { scope: "row" },
            el("a", { href: pairUrl(code), "data-lang": code }, info.name),
            " ",
            el("span", { class: "num-grade", title: `${info.grade} evidence` }, GRADE_MARKS[info.grade] || ""),
          ),
          ...themes.map((corner) => {
            const share = info.corners[corner.id] / corner.total;
            return el(
              "td",
              { class: `num-cell map-bin-${shareClass(share, largest)}`, title: `${info.name}, ${corner.label}: ${number(info.corners[corner.id])} of ${number(corner.total)}` },
              whole(share),
            );
          }),
          el("td", { class: "num-right" }, number(info.named_total)),
        ),
      ),
    );
  }

  const SHAPES = {
    strong: (x, y) => svgEl("circle", { cx: x, cy: y, r: 5.5 }),
    moderate: (x, y) => svgEl("rect", { x: x - 5, y: y - 5, width: 10, height: 10 }),
    thin: (x, y) => svgEl("polygon", { points: `${x},${y - 6.5} ${x + 6.5},${y + 5} ${x - 6.5},${y + 5}` }),
  };

  function renderScatter() {
    const host = $("num-scatter");
    const rows = manifest.langs.map((code) => manifest.languages[code]).filter((info) => info.senses > 0 && info.named_total > 0);
    const fit = sizeFit();
    chart(host, () => {
      const width = host.clientWidth;
      if (!width) return;
      const height = Math.round(Math.min(440, Math.max(300, width * 0.66)));
      const svg = canvas(host, width, height, "Each language: dictionary senses read against concepts named, both on log scales");
      const log = Math.log10;
      const xs = rows.map((info) => info.senses);
      const ys = rows.map((info) => info.named_total);
      const x0 = Math.min(...xs) / 1.6;
      const x1 = Math.max(...xs) * 1.6;
      const y0 = Math.min(...ys) / 1.6;
      const y1 = Math.max(...ys) * 1.6;
      const powers = (lo, hi) => {
        const out = [];
        for (let p = Math.ceil(log(lo)); p <= Math.floor(log(hi)); p += 1) out.push(10 ** p);
        return out;
      };
      const yTicks = powers(y0, y1);
      const m = { top: 10, right: 12, bottom: 36, left: Math.ceil(Math.max(...yTicks.map((v) => measure(svg, compact(v))))) + 10 };
      const X = (v) => m.left + ((log(v) - log(x0)) / (log(x1) - log(x0))) * (width - m.left - m.right);
      const Y = (v) => height - m.bottom - ((log(v) - log(y0)) / (log(y1) - log(y0))) * (height - m.top - m.bottom);
      for (const v of yTicks) {
        svg.append(svgEl("line", { class: "num-grid", x1: m.left, x2: width - m.right, y1: Y(v), y2: Y(v) }));
        write(svg, m.left - 8, Y(v), compact(v), { dy: "0.32em", "text-anchor": "end" });
      }
      for (const v of powers(x0, x1)) {
        svg.append(svgEl("line", { class: "num-grid", x1: X(v), x2: X(v), y1: m.top, y2: height - m.bottom }));
        write(svg, X(v), height - m.bottom + 17, compact(v), { "text-anchor": "middle" });
      }
      svg.append(svgEl("line", { class: "num-axis", x1: m.left, x2: width - m.right, y1: height - m.bottom, y2: height - m.bottom }));
      write(svg, width - m.right, height - 3, "Senses read", { "text-anchor": "end" });
      const yTitle = "Concepts named";
      write(svg, m.left + 6, m.top + 11, yTitle, { class: "num-strong" });
      const fy = (v) => 10 ** (fit.intercept + fit.slope * log(v));
      const lo = Math.min(...xs);
      const hi = Math.max(...xs);
      svg.append(svgEl("line", { class: "num-fit", x1: X(lo), y1: Y(fy(lo)), x2: X(hi), y2: Y(fy(hi)) }));

      const points = rows.map((info) => ({ info, name: info.name, px: X(info.senses), py: Y(info.named_total) }));
      for (const { info, px, py } of points) {
        const mark = (SHAPES[info.grade] || SHAPES.strong)(px, py);
        mark.setAttribute("class", info.grade === "thin" ? "num-pt num-pt-thin" : "num-pt");
        svg.append(mark);
      }
      placeNames(
        svg,
        points.slice().sort((a, b) => b.info.named_total - a.info.named_total),
        { x0: m.left, x1: width - m.right, y0: m.top, y1: height - m.bottom },
        [{ x0: m.left, x1: m.left + 10 + measure(svg, yTitle, { class: "num-strong" }), y0: m.top, y1: m.top + 15 }],
      );

      const target = hoverTargets(svg, host);
      for (const { info, px, py } of points) {
        target(px, py, 12, [info.name, `${number(info.senses)} senses read`, `${number(info.named_total)} concepts named`, `${info.grade} evidence`]);
      }
    });
  }

  function renderPlacement() {
    const rows = manifest.langs
      .map((code) => manifest.languages[code])
      .filter((info) => info.in_scope > 0)
      .map((info) => ({
        info,
        total: info.in_scope,
        placed: info.senses_in_concepts,
        notEnglish: info.native_unplaced,
        other: Math.max(0, info.not_placed - info.native_unplaced),
      }))
      .sort((a, b) => b.notEnglish / b.total - a.notEnglish / a.total || b.total - a.total);
    $("num-lost-fr").textContent = lostShare("fr");
    $("num-lost-de").textContent = lostShare("de");
    const host = $("num-placement");
    chart(host, () =>
      rowBars(host, {
        rows,
        title: "In-scope senses per language, by where they went",
        name: (row) => row.info.name,
        right: (row) => whole(row.notEnglish / row.total),
        parts: (row) =>
          [
            ["In a concept", row.placed, "seg-line"],
            ["Gloss not in English", row.notEnglish, "seg-ink"],
            ["In no concept for another reason", row.other, "seg-tint"],
          ].map(([what, n, cls]) => ({
            share: n / row.total,
            cls,
            tip: [row.info.name, `${what}: ${number(n)} of ${number(row.total)} (${percent(n, row.total)})`],
          })),
      }),
    );
  }

  function renderMix() {
    const themes = themesOf(manifest);
    const rows = manifest.langs
      .map((code) => manifest.languages[code])
      .map((info) => ({ info, total: themes.reduce((sum, corner) => sum + info.corners[corner.id], 0) }))
      .filter((row) => row.total > 0)
      .sort((a, b) => b.total - a.total);
    const host = $("num-mix");
    chart(host, () =>
      rowBars(host, {
        rows,
        title: "Theme mix per language",
        name: (row) => row.info.name,
        parts: (row) =>
          themes.map((corner) => {
            const n = row.info.corners[corner.id];
            return {
              share: n / row.total,
              cls: `seg-${sign(corner.id)}`,
              tip: [row.info.name, `${corner.label}: ${tenth(n / row.total)} of its named concepts (${number(n)})`],
            };
          }),
      }),
    );
  }

  // The concept list is large, so it loads only when its section comes near.
  function watchReach() {
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        loadConceptList(manifest)
          .then(renderReach)
          .catch((error) => {
            console.error(error);
            $("num-reach").replaceChildren(el("p", { class: "quiet" }, "The concept list could not be loaded. Please reload the page to try again."));
          });
      },
      { rootMargin: "600px 0px" },
    );
    observer.observe($("num-reach-section"));
  }

  function renderReach(list) {
    const languages = manifest.langs.length;
    const counts = new Array(languages + 1).fill(0);
    for (const row of list) if (row[3] >= 1 && row[3] <= languages) counts[row[3]] += 1;
    $("num-reach-one").textContent = number(counts[1]);
    $("num-universal").replaceChildren(...list.filter((row) => row[3] === languages).map((row) => el("li", {}, conceptRef(row[0], row[1], row[2]))));
    const rows = counts.slice(1).map((n, index) => ({ k: index + 1, n }));
    const host = $("num-reach");
    chart(host, () => {
      const width = host.clientWidth;
      if (!width) return;
      const height = 220;
      const svg = canvas(host, width, height, "Concepts by the number of languages that name them");
      const max = Math.max(1, ...rows.map((row) => row.n));
      const step = niceStep(max / 4);
      const top = Math.ceil(max / step) * step;
      const ticks = [];
      for (let v = 0; v <= top; v += step) ticks.push(v);
      const m = { top: 8, right: 4, bottom: 36, left: Math.ceil(Math.max(...ticks.map((v) => measure(svg, compact(v))))) + 10 };
      const Y = (v) => height - m.bottom - (v / top) * (height - m.top - m.bottom);
      const band = (width - m.left - m.right) / rows.length;
      for (const v of ticks) {
        svg.append(svgEl("line", { class: "num-grid", x1: m.left, x2: width - m.right, y1: Y(v), y2: Y(v) }));
        write(svg, m.left - 8, Y(v), compact(v), { dy: "0.32em", "text-anchor": "end" });
      }
      const every = Math.max(1, Math.ceil(26 / band));
      const shown = rows.map((row) => row.k).filter((k) => (k - 1) % every === 0);
      if (!shown.includes(languages)) {
        if (languages - shown[shown.length - 1] < every) shown.pop();
        shown.push(languages);
      }
      for (const k of shown) write(svg, m.left + (k - 0.5) * band, height - m.bottom + 17, k, { "text-anchor": "middle" });
      write(svg, width - m.right, height - 3, "Languages that name the concept", { "text-anchor": "end" });
      const tip = tooltip(host);
      for (const row of rows) {
        const rect = svgEl("rect", {
          class: row.k === languages ? "seg-ink" : "seg-line",
          x: (m.left + (row.k - 1) * band + band * 0.12).toFixed(1),
          width: (band * 0.76).toFixed(1),
          y: Y(row.n).toFixed(1),
          height: Math.max(0, Y(0) - Y(row.n)).toFixed(1),
        });
        hover(rect, tip, host, () => [`Named by ${row.k} of ${languages} languages`, `${number(row.n)} concepts`], Y(row.n));
        svg.append(rect);
      }
      svg.append(svgEl("line", { class: "num-axis", x1: m.left, x2: width - m.right, y1: Y(0), y2: Y(0) }));
    });
  }

  /* One language */

  function validatePair() {
    const codes = manifest.langs;
    if (!codes.includes(pair.lang)) pair.lang = codes.includes("de") ? "de" : codes[0];
    if (!codes.includes(pair.vs) || pair.vs === pair.lang) pair.vs = codes.find((code) => code !== pair.lang && code === "vi") || codes.find((code) => code !== pair.lang);
  }

  function fillPickers() {
    const options = manifest.langs.map((code) => [code, manifest.languages[code].name]).sort((a, b) => a[1].localeCompare(b[1], "en"));
    for (const [id, which] of [["num-pick-lang", "lang"], ["num-pick-vs", "vs"]]) {
      const select = $(id);
      select.replaceChildren(...options.map(([code, name]) => el("option", { value: code }, name)));
      select.addEventListener("change", () => (which === "lang" ? setPair(select.value, undefined) : setPair(undefined, select.value)));
    }
  }

  // Picking the same language in both fields swaps them instead.
  function setPair(lang, vs) {
    const next = { lang: lang ?? pair.lang, vs: vs ?? pair.vs };
    if (next.lang === next.vs) {
      if (lang !== undefined) next.vs = pair.lang !== next.lang ? pair.lang : next.lang === "de" ? "vi" : "de";
      else next.lang = pair.vs !== next.vs ? pair.vs : next.vs === "de" ? "vi" : "de";
    }
    Object.assign(pair, next);
    const url = new URL(location.href);
    url.searchParams.set("lang", pair.lang);
    url.searchParams.set("vs", pair.vs);
    history.replaceState(null, "", url);
    if (rendered.has("language")) renderLanguage();
  }

  function renderSummary(info, code) {
    const note = info.reviewed
      ? "The index view is machine-classified; its core entries were also reviewed against dictionaries (see Reviewed core)."
      : info.pilot
        ? "Machine-classified and checked by sample; its core entries are not reviewed yet."
        : "Machine-classified and checked by sample.";
    $("num-summary").replaceChildren(
      `${info.name} names ${number(info.named_total)} of the ${number(manifest.totals.concepts)} concepts in the index, from ${number(info.senses)} dictionary senses read. `,
      gradeBadge(info),
      `, sample precision ${whole(info.precision)}. ${note} `,
      el("a", { href: pageUrl("language.html", { code, ...(info.pilot ? { view: "index" } : {}) }) }, `Open the ${info.name} profile`),
      ".",
    );
  }

  function renderHexagon(a, b) {
    const themes = themesOf(manifest);
    const share = (info, corner) => info.corners[corner.id] / corner.total;
    const largest = Math.max(...themes.flatMap((corner) => [share(a, corner), share(b, corner)]));
    const top = Math.max(0.1, Math.ceil(largest * 10) / 10);
    const series = [a, b].map((info) => ({
      scores: Object.fromEntries(themes.map((corner) => [sign(corner.id), (share(info, corner) / top) * 100])),
      counts: {},
    }));
    $("num-hexagon").replaceChildren(
      drawHexagon(themes.map((corner) => sign(corner.id)), series, { label: `Share of each theme named: ${a.name}, solid line, and ${b.name}, dashed line` }),
    );
    $("num-hex-legend").replaceChildren(el("li", {}, seriesSwatch(0), a.name), el("li", {}, seriesSwatch(1), b.name));
    $("num-hex-scale").textContent = `${whole(top)} of a theme's concepts`;
  }

  function renderThemeTable(a, b) {
    $("num-th-a").textContent = a.name;
    $("num-th-b").textContent = b.name;
    $("num-theme-body").replaceChildren(
      ...manifest.corners.map((corner) =>
        el(
          "tr",
          {},
          el("th", { scope: "row" }, corner.label, el("span", { class: "quiet" }, ` of ${number(corner.total)}`)),
          ...[a, b].map((info) =>
            el("td", {}, number(info.corners[corner.id]), el("span", { class: "quiet" }, ` · ${percent(info.corners[corner.id], corner.total)}`)),
          ),
        ),
      ),
    );
  }

  function wordLinks(words, code) {
    const seen = new Set();
    const out = [];
    for (const [word, packed] of words) {
      if (seen.has(word) || seen.size >= 3) continue;
      if (seen.size) out.push(" · ");
      seen.add(word);
      out.push(el("a", { href: entryUrl(packed, word, code), lang: code }, word));
    }
    return out;
  }

  const noneRow = () => el("tr", {}, el("td", { colspan: "3", class: "quiet" }, "None so far."));

  function renderGives(profile, code) {
    $("num-gives-total").textContent = number(profile.gives_total);
    const rows = profile.gives.filter((item) => !item.id.startsWith("rivalry")).slice(0, 8);
    $("num-gives").replaceChildren(
      ...(rows.length
        ? rows.map((item) =>
            el(
              "tr",
              {},
              el("td", {}, conceptRef(item.id, item.label, item.auto)),
              el("td", {}, ...wordLinks(item.words, code)),
              el("td", { class: "num-right" }, number(item.named_by)),
            ),
          )
        : [noneRow()]),
    );
  }

  function renderGaps(profile) {
    $("num-gaps-total").textContent = number(profile.gaps_total);
    const tiers = manifest.gap_tiers.filter((tier) => profile.gap_tiers[tier]).sort((x, y) => profile.gap_tiers[y] - profile.gap_tiers[x]);
    const max = Math.max(1, ...tiers.map((tier) => profile.gap_tiers[tier]));
    $("num-reasons").replaceChildren(
      ...tiers.map((tier) =>
        el(
          "div",
          { class: "num-reason" },
          el("span", {}, capital(GAP_TIER_TEXT[tier] || tier)),
          bar(profile.gap_tiers[tier] / max),
          el("span", { class: "num-right" }, number(profile.gap_tiers[tier])),
        ),
      ),
    );
    const rows = profile.gaps.filter((item) => !item.id.startsWith("rivalry")).slice(0, 8);
    $("num-gaps").replaceChildren(
      ...(rows.length
        ? rows.map((item) =>
            el(
              "tr",
              {},
              el("td", {}, conceptRef(item.id, item.label, item.auto)),
              el("td", { class: "num-right" }, number(item.named_by)),
              el("td", {}, capital(GAP_TIER_TEXT[manifest.gap_tiers[item.tier]] || "")),
            ),
          )
        : [noneRow()]),
    );
  }

  const FORM_CLASSES = ["seg-ink", "seg-muted", "seg-line", "seg-tint"];

  function renderForms(rows) {
    const host = $("num-forms");
    chart(host, () =>
      rowBars(host, {
        rows,
        rowHeight: 22,
        gap: 10,
        inside: true,
        title: "Senses placed in concepts, by form",
        name: (row) => row.info.name,
        parts: (row) =>
          manifest.hows.map((form, index) => {
            const n = row.profile.how[form] || 0;
            return {
              share: n / row.total,
              cls: FORM_CLASSES[index % FORM_CLASSES.length],
              tip: [row.info.name, `${capital(form)}: ${tenth(n / row.total)} (${number(n)} senses)`],
            };
          }),
      }),
    );
  }

  function renderFunnel(a, b) {
    const steps = (info) =>
      [
        ["Senses read", info.senses],
        ["Candidates", info.candidates],
        ["In scope", info.in_scope],
        ["In a concept", info.senses_in_concepts],
      ].map(([stage, n]) => ({ stage, n, share: info.senses ? n / info.senses : 0 }));
    const sa = steps(a);
    const sb = steps(b);
    const host = $("num-funnel");
    chart(host, () => {
      const width = host.clientWidth;
      if (!width) return;
      const stepHeight = 46;
      const svg = canvas(host, width, sa.length * stepHeight, `From senses read to concepts: ${a.name}, thick bars, and ${b.name}, thin bars`);
      const value = (step) => `${number(step.n)} · ${tenth(step.share)}`;
      const left = Math.ceil(Math.max(...sa.map((step) => measure(svg, step.stage, { class: "num-strong" })))) + 12;
      const rightWidth = Math.ceil(Math.max(...sa.concat(sb).map((step) => measure(svg, value(step))))) + 10;
      const span = Math.max(10, width - left - rightWidth);
      const tip = tooltip(host);
      sa.forEach((step, index) => {
        const y = index * stepHeight + 2;
        const other = sb[index];
        write(svg, left - 8, y + 8, step.stage, { class: "num-strong", dy: "0.32em", "text-anchor": "end" });
        svg.append(svgEl("rect", { class: "seg-ink", x: left, y, width: Math.max(1, step.share * span).toFixed(1), height: 16 }));
        svg.append(svgEl("rect", { class: "seg-muted", x: left, y: y + 20, width: Math.max(1, other.share * span).toFixed(1), height: 5 }));
        write(svg, left + step.share * span + 6, y + 8, value(step), { dy: "0.32em" });
        write(svg, left + other.share * span + 6, y + 23, tenth(other.share), { dy: "0.32em" });
        const hit = svgEl("rect", { class: "num-hit", x: 0, y: y - 2, width, height: stepHeight - 4 });
        hover(hit, tip, host, () => [step.stage, `${a.name}: ${value(step)}`, `${b.name}: ${value(other)}`], y);
        svg.append(hit);
      });
    });
  }

  let languageRun = 0;

  async function renderLanguage() {
    const run = ++languageRun;
    const a = manifest.languages[pair.lang];
    const b = manifest.languages[pair.vs];
    $("num-pick-lang").value = pair.lang;
    $("num-pick-vs").value = pair.vs;
    renderSummary(a, pair.lang);
    renderHexagon(a, b);
    renderThemeTable(a, b);
    renderFunnel(a, b);
    let profiles;
    try {
      profiles = await Promise.all([pair.lang, pair.vs].map((code) => loadIndexFile(manifest, `lang/${code}/profile.json`)));
    } catch (error) {
      console.error(error);
      for (const id of ["num-gives", "num-gaps"]) {
        $(id).replaceChildren(el("tr", {}, el("td", { colspan: "3", class: "quiet" }, "This language's profile could not be loaded.")));
      }
      return;
    }
    if (run !== languageRun) return;
    const [pa, pb] = profiles;
    renderGives(pa, pair.lang);
    renderGaps(pa);
    renderForms(
      [
        [a, pa],
        [b, pb],
      ]
        .map(([info, profile]) => ({ info, profile, total: manifest.hows.reduce((sum, form) => sum + (profile.how[form] || 0), 0) }))
        .filter((row) => row.total > 0),
    );
  }

  /* Reviewed core */

  async function renderCore() {
    let data;
    try {
      data = await loadData();
    } catch (error) {
      console.error(error);
      $("num-core-body").replaceChildren(el("tr", {}, el("td", { class: "quiet" }, "The core data could not be loaded. Please reload the page to try again.")));
      return;
    }
    const codes = Object.keys(data.languages);
    const german = data.languages.de;
    const reviewed = german ? reviewText(german) : "not yet reviewed";
    $("num-core-reviewed").textContent = reviewed.charAt(0).toLowerCase() + reviewed.slice(1);
    $("num-core-head").replaceChildren(
      el("th", { scope: "col" }, "Theme"),
      ...codes.map((code) => el("th", { scope: "col" }, data.languages[code].language, el("br"), el("span", { class: "quiet" }, capital(reviewText(data.languages[code]))))),
    );
    $("num-core-body").replaceChildren(
      ...data.corners.map((corner) =>
        el(
          "tr",
          {},
          el("th", { scope: "row" }, cornerLabel(corner)),
          ...codes.map((code) => {
            const counts = data.languages[code].corners[corner];
            return el("td", {}, `${counts.named} of ${counts.possible}`, bar(counts.score / 100));
          }),
        ),
      ),
    );
    if (!german) return;

    const others = codes.filter((code) => code !== "de");
    const wordFor = (code, id) => {
      const entry = findEntry(data.languages[code], id);
      return entry && entry.form !== "none" && entry.holds_word !== false ? entry.text : "";
    };
    const shortName = (code) => data.languages[code].language.split(" (")[0];
    $("num-gapcards").replaceChildren(
      ...german.gaps.map((id) => {
        const concept = findConcept(data, id);
        const entry = findEntry(german, id);
        const own = entry && entry.form !== "none" ? `${entry.text}${entry.status && entry.status !== "unreviewed" ? ` (${entry.status})` : ""}` : "";
        const workarounds = (entry && entry.alternatives ? entry.alternatives : []).map((alt) => `${alt.text}${alt.status ? ` (${alt.status})` : ""}`).join("; ");
        const rows = [
          ...others.map((code) => [shortName(code), wordFor(code, id), "none found", code]),
          ["German", own, "no word or phrase", "de"],
          ...(workarounds ? [["Workarounds", workarounds, "", "de"]] : []),
        ];
        return el(
          "article",
          { class: "num-gapcard" },
          el("h3", {}, el("a", { href: pageUrl("concept.html", { id }) }, concept.short || concept.meaning)),
          el("p", { class: "num-theme" }, cornerLabel(concept.corner)),
          el("dl", {}, ...rows.flatMap(([term, value, empty, code]) => [el("dt", {}, term), value ? el("dd", { lang: code }, value) : el("dd", { class: "num-none" }, empty)])),
          ...(entry && entry.gap_note ? [el("p", { class: "num-why" }, entry.gap_note)] : []),
        );
      }),
    );
    $("num-core-gives").replaceChildren(
      ...german.gives.map((id) => {
        const entry = findEntry(german, id);
        const concept = findConcept(data, id);
        return el("li", {}, el("b", { lang: "de" }, entry ? entry.text : ""), el("a", { href: pageUrl("concept.html", { id }) }, concept.short || concept.meaning));
      }),
    );
  }

  /* Hypothesis: the cooperation test, under the rule fixed before it ran. The page only reads and draws the
     results; the words behind each score load from hypothesis-words.json when their section comes near. */

  const MINUS = "−";
  const signed = (value, digits = 2) => `${value < 0 ? MINUS : value > 0 ? "+" : ""}${Math.abs(value).toFixed(digits)}`;
  // A size-fair score as more or less than its size predicts: 0.92 reads −8%.
  const delta = (score) => {
    const change = Math.round((score - 1) * 100);
    return change ? `${change < 0 ? MINUS : "+"}${Math.abs(change)}%` : "0%";
  };
  // A chance p as a share of tries, never rounded across the line the verdict draws (alpha).
  const chance = (p, alpha) => {
    if (p < 0.001) return "under 0.1%";
    const text = percent(p, 1);
    return p < alpha && parseFloat(text) >= alpha * 100 ? `under ${alpha * 100}%` : text;
  };
  const listOf = new Intl.ListFormat("en-GB", { style: "long", type: "conjunction" });
  const names = (items) => (items.length ? listOf.format(items) : "none");
  const median = (values) => {
    const sorted = values.slice().sort((a, b) => a - b);
    const mid = sorted.length >> 1;
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  };
  // WALS wording, with its quote marks set as quotes.
  const walsText = (value) => (!value || value === "not coded" ? "Not coded" : value.replace(/'([^']*)'/g, "‘$1’"));
  const pronounText = (info) =>
    info.pron === "drop" ? "Can be dropped" : info.pron === "required" ? "Required" : info.f101 === "Mixed" ? "Mixed, left out" : "Not coded, left out";
  const scoreLines = (info) => [
    info.language,
    `Score ${delta(info.score)}: ${number(info.core)} core concepts, ${number(Math.round(info.expected))} expected for its size`,
    `Individualism ${info.idv}, ${info.idv_row}${info.idv_how === "region" ? " (regional score)" : ""}`,
    `Subject pronoun: ${pronounText(info).toLowerCase()}`,
  ];
  const hypPick = { lang: "de", sub: "com-mutual-aid" };
  let hypWords = null;

  // Score ticks around 1, which is "as its size predicts", padded so no mark sits on an edge.
  function scoreScale(rows) {
    const scores = rows.map((row) => row.score);
    const lo = Math.min(...scores);
    const hi = Math.max(...scores);
    const pad = (hi - lo) * 0.14 || 0.05;
    const domain = [lo - pad, hi + pad];
    const step = niceStep((domain[1] - domain[0]) / 5);
    const ticks = [];
    for (let k = Math.ceil(domain[0] / step); k * step <= domain[1] + 1e-9; k += 1) ticks.push(k * step);
    return { domain, ticks };
  }

  function scoreGrid(svg, scale, m, width, height) {
    const [d0, d1] = scale.domain;
    const Y = (v) => height - m.bottom - ((v - d0) / (d1 - d0)) * (height - m.top - m.bottom);
    for (const v of scale.ticks) {
      svg.append(svgEl("line", { class: "num-grid", x1: m.left, x2: width - m.right, y1: Y(v), y2: Y(v) }));
      write(svg, m.left - 8, Y(v), delta(v), { dy: "0.32em", "text-anchor": "end" });
    }
    svg.append(svgEl("line", { class: "num-fit", x1: m.left, x2: width - m.right, y1: Y(1), y2: Y(1) }));
    svg.append(svgEl("line", { class: "num-axis", x1: m.left, x2: width - m.right, y1: height - m.bottom, y2: height - m.bottom }));
    write(svg, m.left, 13, "Core concepts named, against its size", { class: "num-strong" });
    return Y;
  }

  function fillHypothesis(hyp) {
    const run = hyp.run;
    const main = hyp.tests.find((test) => test.key === "main");
    const tested = hyp.languages.filter((info) => info.tested);
    const values = {
      n: number(tested.length),
      verdict: main.verdict,
      rho: signed(main.rho),
      p_culture: chance(main.p_culture, run.alpha),
      share_won: whole(main.share_won),
      n_drop: number(main.n_drop),
      n_required: number(main.n_required),
      splits: number(main.splits),
      p_grammar: chance(main.p_grammar, run.alpha),
      rho_crit: main.rho_crit.toFixed(2),
      pairs_needed: number(main.pairs_needed),
      pairs: number(main.pairs),
      regions: names(tested.filter((info) => info.idv_how === "region").map((info) => `${info.language} (${info.idv_row})`)),
      thin: names(hyp.languages.filter((info) => !info.tested).map((info) => info.language)),
      uncoded: names(tested.filter((info) => info.f101 === "not coded").map((info) => info.language)),
      mixed: names(tested.filter((info) => info.f101 === "Mixed").map((info) => info.language)),
      alts: `other country picks: ${names(tested.filter((info) => info.alt_row).map((info) => `${info.alt_row} for ${info.language}`))}`,
      shuffles: number(run.shuffles),
      seed: String(run.seed),
      alpha: String(run.alpha),
      slope: run.fit_slope.toFixed(3),
      core_concepts: number(run.core_concepts),
      core_subfields: number(hyp.subfields.length),
      subnames: names(hyp.subfields.map((sub) => sub.name)),
      community_concepts: number(run.community_concepts),
      lost_fr: lostShare("fr"),
      lost_de: lostShare("de"),
      ran: new Date(run.ran_utc).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }),
      index_v: run.index_v,
      fingerprint: run.rule_sha256.slice(0, 12),
    };
    for (const node of document.querySelectorAll("[data-hyp]")) {
      if (node.dataset.hyp in values) node.textContent = values[node.dataset.hyp];
    }
    // Only the sentences that match the result show.
    const show = (scope, attribute, value) => {
      for (const node of scope.querySelectorAll(`[${attribute}]`)) node.hidden = node.getAttribute(attribute) !== value;
    };
    const why = $("num-hyp-why");
    show(why, "data-case", main.case);
    show(why, "data-dir", main.dir);
    show(why, "data-clears", main.clears);
    show(document.querySelector('[data-dir-of="culture"]'), "data-dir", main.culture_dir);
    show(document.querySelector('[data-dir-of="grammar"]'), "data-dir", main.grammar_dir);
  }

  // Culture yardstick: individualism against the size-fair score.
  function renderHypScatter(hyp) {
    const host = $("num-hyp-scatter");
    const rows = hyp.languages.filter((info) => info.tested && info.idv !== null && info.score !== null);
    const scale = scoreScale(rows);
    chart(host, () => {
      const width = host.clientWidth;
      if (!width) return;
      const height = Math.round(Math.min(460, Math.max(300, width * 0.52)));
      const svg = canvas(host, width, height, "Each tested language: the individualism score of its country against its cooperation score");
      const m = { top: 24, right: 14, bottom: 44, left: Math.ceil(Math.max(...scale.ticks.map((v) => measure(svg, delta(v))))) + 10 };
      const X = (v) => m.left + (v / 100) * (width - m.left - m.right);
      const Y = scoreGrid(svg, scale, m, width, height);
      for (const v of [0, 25, 50, 75, 100]) {
        write(svg, X(v), height - m.bottom + 17, v, { "text-anchor": v === 0 ? "start" : v === 100 ? "end" : "middle" });
      }
      const roomy = width - m.left - m.right > 420;
      write(svg, m.left, height - 5, roomy ? "← more community-minded" : "← community-minded");
      write(svg, width - m.right, height - 5, roomy ? "more individualist (Hofstede) →" : "individualist →", { "text-anchor": "end" });

      const alts = rows.filter((info) => info.alt_idv !== null && info.alt_idv !== info.idv);
      for (const info of alts) {
        svg.append(svgEl("line", { class: "num-alt-link", x1: X(info.idv), x2: X(info.alt_idv), y1: Y(info.score), y2: Y(info.score) }));
        svg.append(svgEl("circle", { class: "num-pt-alt", cx: X(info.alt_idv), cy: Y(info.score), r: 5 }));
      }
      const points = rows.map((info) => ({ info, name: info.language, px: X(info.idv), py: Y(info.score) }));
      for (const { info, px, py } of points) {
        const mark = (SHAPES[info.grade] || SHAPES.strong)(px, py);
        mark.setAttribute("class", "num-pt");
        svg.append(mark);
      }
      // The other picks and the dashed links to them are kept clear of names.
      placeNames(
        svg,
        points.slice().sort((a, b) => b.info.score - a.info.score),
        { x0: m.left, x1: width - m.right, y0: m.top - 4, y1: height - m.bottom },
        alts.map((info) => ({
          x0: Math.min(X(info.idv), X(info.alt_idv)) - 6,
          x1: Math.max(X(info.idv), X(info.alt_idv)) + 6,
          y0: Y(info.score) - 6,
          y1: Y(info.score) + 6,
        })),
      );

      const target = hoverTargets(svg, host);
      for (const info of alts) {
        target(X(info.alt_idv), Y(info.score), 10, [`${info.language}, other country pick`, `Individualism ${info.alt_idv}, ${info.alt_row}`, `instead of ${info.idv}, ${info.idv_row}`]);
      }
      for (const { info, px, py } of points) target(px, py, 12, scoreLines(info));
    });
  }

  // Grammar yardstick: the same scores, by whether the subject pronoun can be dropped.
  function renderHypStrip(hyp) {
    const host = $("num-hyp-strip");
    const scored = hyp.languages.filter((info) => info.tested && info.score !== null);
    const rows = scored.filter((info) => info.pron !== "out");
    const scale = scoreScale(scored);
    const groups = [["required", "Pronoun required"], ["drop", "Can be dropped"]];
    chart(host, () => {
      const width = host.clientWidth;
      if (!width) return;
      const height = Math.round(Math.min(440, Math.max(320, width * 0.78)));
      const svg = canvas(host, width, height, "Cooperation score by subject-pronoun grammar, with each group's median");
      const left = Math.ceil(Math.max(...scale.ticks.map((v) => measure(svg, delta(v))))) + 10;
      const band = (width - left - 6) / groups.length;
      const sets = groups.map(([key, label]) => {
        const members = rows.filter((info) => info.pron === key).sort((a, b) => b.score - a.score);
        return { label, members, mid: members.length ? median(members.map((info) => info.score)) : 1 };
      });
      // Under each group: its size and median, on one line where it fits and on two where it doesn't.
      const footer = (set) => [`${set.members.length} languages`, `median ${delta(set.mid)}`];
      const oneLine = sets.every((set) => measure(svg, footer(set).join(" · ")) <= band - 8);
      const m = { top: 24, right: 6, bottom: oneLine ? 44 : 58, left };
      const Y = scoreGrid(svg, scale, m, width, height);
      const drawn = [];
      sets.forEach(({ label, members, mid }, index) => {
        if (!members.length) return;
        const x0 = m.left + index * band;
        const cx = x0 + Math.min(34, band * 0.2);
        // Marks close in score sit side by side.
        const placed = [];
        for (const info of members) {
          const py = Y(info.score);
          const near = placed.filter((p) => Math.abs(p.py - py) < 9).length;
          placed.push({ info, px: cx + (near ? (near % 2 ? 1 : -1) * Math.ceil(near / 2) * 9 : 0), py });
        }
        svg.append(svgEl("line", { class: "num-median", x1: cx - 20, x2: cx + 20, y1: Y(mid), y2: Y(mid) }));
        write(svg, x0 + band / 2, height - m.bottom + 17, label, { class: "num-strong", "text-anchor": "middle" });
        const lines = oneLine ? [footer({ members, mid }).join(" · ")] : footer({ members, mid });
        lines.forEach((line, i) => write(svg, x0 + band / 2, height - 5 - (lines.length - 1 - i) * 15, line, { "text-anchor": "middle" }));
        // Names in a column to the right, pushed apart and joined to their marks by thin leaders.
        const labelX = cx + 30;
        const room = x0 + band - labelX - 4;
        const column = placed.slice().sort((a, b) => a.py - b.py);
        const ys = [];
        column.forEach((p, i) => ys.push(Math.max(p.py, i ? ys[i - 1] + 13 : m.top)));
        for (let i = ys.length - 1; i >= 0; i -= 1) ys[i] = Math.min(ys[i], i < ys.length - 1 ? ys[i + 1] - 13 : height - m.bottom - 6);
        column.forEach((p, i) => {
          const full = `${p.info.language} ${delta(p.info.score)}`;
          const text = measure(svg, full) <= room ? full : measure(svg, p.info.language) <= room ? p.info.language : null;
          if (!text) return;
          svg.append(svgEl("line", { class: "num-leader", x1: p.px + 6, x2: labelX - 3, y1: p.py, y2: ys[i] }));
          write(svg, labelX, ys[i], text, { class: "num-name", dy: "0.32em" });
        });
        for (const { info, px, py } of placed) {
          const mark = (SHAPES[info.grade] || SHAPES.strong)(px, py);
          mark.setAttribute("class", "num-pt");
          svg.append(mark);
        }
        drawn.push(...placed);
      });
      const target = hoverTargets(svg, host);
      for (const { info, px, py } of drawn) target(px, py, 10, scoreLines(info));
    });
  }

  // What chance alone gives: every shuffle or split, with the real result marked.
  function renderHypNull(hyp, test) {
    const host = $(`num-hyp-null-${test}`);
    const main = hyp.tests.find((row) => row.key === "main");
    const culture = test === "culture";
    const rows = culture
      ? hyp.null.culture.map((bin) => ({ x: (bin.lo + bin.hi) / 2, lo: bin.lo, hi: bin.hi, n: bin.n }))
      : hyp.null.grammar.map((bin) => ({ x: bin.share, n: bin.n }));
    const observed = culture ? main.rho : main.share_won;
    const middle = culture ? 0 : 0.5;
    const extreme = (row) => Math.abs(row.x - middle) >= Math.abs(observed - middle) - 1e-9;
    const total = rows.reduce((sum, row) => sum + row.n, 0);
    const step = culture ? rows[0].hi - rows[0].lo : rows[1].x - rows[0].x;
    chart(host, () => {
      const width = host.clientWidth;
      if (!width) return;
      const height = 170;
      const svg = canvas(
        host,
        width,
        height,
        culture ? `Correlations from ${number(total)} shuffles, with the real one marked` : `Share of pairs won in all ${number(total)} splits, with the real one marked`,
      );
      const m = { top: 24, right: 10, bottom: 28, left: 10 };
      const [x0, x1] = culture ? [-1, 1] : [0, 1];
      const X = (v) => m.left + ((v - x0) / (x1 - x0)) * (width - m.left - m.right);
      const max = Math.max(...rows.map((row) => row.n));
      const Y = (v) => height - m.bottom - (v / max) * (height - m.top - m.bottom);
      const slot = X(x0 + step) - X(x0);
      const barWidth = Math.max(1, slot - 1.5);
      const tip = tooltip(host);
      for (const row of rows) {
        if (!row.n) continue;
        const left = culture ? X(row.lo) + 0.75 : X(row.x) - barWidth / 2;
        svg.append(
          svgEl("rect", {
            class: extreme(row) ? "seg-ink" : "seg-line num-faint",
            x: left.toFixed(1),
            width: barWidth.toFixed(1),
            y: Y(row.n).toFixed(1),
            height: Math.max(0.5, Y(0) - Y(row.n)).toFixed(1),
          }),
        );
        const hit = svgEl("rect", { class: "num-hit", x: (left - 0.75).toFixed(1), width: slot.toFixed(1), y: m.top, height: Y(0) - m.top });
        const share = percent(row.n, total);
        hover(hit, tip, host, () => (culture ? [`ρ from ${signed(row.lo)} to ${signed(row.hi)}`, `${number(row.n)} shuffles (${share})`] : [`${whole(row.x)} of pairs won`, `${number(row.n)} splits (${share})`]), Y(row.n));
        svg.append(hit);
      }
      svg.append(svgEl("line", { class: "num-axis", x1: m.left, x2: width - m.right, y1: Y(0), y2: Y(0) }));
      for (const v of culture ? [-1, -0.5, 0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1]) {
        const text = culture ? (v ? signed(v, 1).replace(".0", "") : "0") : whole(v);
        write(svg, X(v), height - m.bottom + 16, text, { "text-anchor": v === x0 ? "start" : v === x1 ? "end" : "middle" });
      }
      const mirror = 2 * middle - observed;
      svg.append(svgEl("line", { class: "num-obs-mirror", x1: X(mirror), x2: X(mirror), y1: m.top - 2, y2: Y(0) }));
      svg.append(svgEl("line", { class: "num-obs", x1: X(observed), x2: X(observed), y1: m.top - 6, y2: Y(0) }));
      const label = `this test: ${culture ? signed(observed) : whole(observed)}`;
      const labelWidth = measure(svg, label, { class: "num-strong" });
      write(svg, Math.min(width - m.right - labelWidth, Math.max(m.left, X(observed) - labelWidth / 2)), m.top - 10, label, { class: "num-strong" });
    });
  }

  function renderHypChecks(hyp) {
    $("num-hyp-checks").replaceChildren(
      ...hyp.tests.map((test) =>
        el(
          "tr",
          test.key === "main" ? { class: "num-main-row" } : {},
          el("th", { scope: "row" }, test.label),
          el("td", { class: "num-right" }, signed(test.rho)),
          el("td", { class: "num-right" }, chance(test.p_culture, hyp.run.alpha)),
          el("td", { class: "num-right" }, `${number(test.pairs_won)} of ${number(test.pairs)} (${whole(test.share_won)})`),
          el("td", { class: "num-right" }, chance(test.p_grammar, hyp.run.alpha)),
          el("td", {}, test.verdict),
        ),
      ),
    );
  }

  function renderHypTable(hyp) {
    const rows = hyp.languages
      .slice()
      .sort((a, b) => Number(b.tested) - Number(a.tested) || (b.score ?? 0) - (a.score ?? 0) || b.core - a.core);
    $("num-hyp-table").replaceChildren(
      ...rows.map((info) =>
        el(
          "tr",
          info.tested ? {} : { class: "num-row-out" },
          el("th", { scope: "row" }, info.language, " ", el("span", { class: "num-grade", title: `${info.grade} evidence` }, GRADE_MARKS[info.grade] || "")),
          el("td", { class: "num-right" }, info.tested ? delta(info.score) : "not counted"),
          el("td", { class: "num-right" }, number(info.core)),
          el("td", { class: "num-right" }, info.idv === null ? "—" : String(info.idv)),
          el("td", {}, info.idv_row || "—", ...(info.idv_how === "region" ? [el("span", { class: "quiet" }, " (regional)")] : [])),
          el("td", {}, pronounText(info)),
          el("td", {}, walsText(info.f39)),
          el("td", {}, walsText(info.f45)),
        ),
      ),
    );
  }

  /* The words behind the score */

  function fillHypPicker(hyp) {
    const select = $("num-hyp-pick");
    const options = hyp.languages.slice().sort((a, b) => a.language.localeCompare(b.language, "en"));
    select.replaceChildren(...options.map((info) => el("option", { value: info.code }, info.tested ? info.language : `${info.language} (not counted)`)));
    select.value = hypPick.lang;
    select.addEventListener("change", () => {
      hypPick.lang = select.value;
      renderHypPanel(hyp);
    });
  }

  function renderHypSummary(hyp, info) {
    const parts = [`${info.language} names ${number(info.core)} of the ${number(hyp.run.core_concepts)} cooperation-core concepts, out of ${number(info.size)} concepts it names in all. `];
    if (info.tested) parts.push(`Languages of its size usually name ${number(Math.round(info.expected))}, so its score is `, el("b", {}, delta(info.score)), ".");
    else parts.push("Its evidence is thin, so it is not counted in the test.");
    $("num-hyp-summary").replaceChildren(...parts);
  }

  // One row per core subfield: the share the language names, and a tick at the median of the tested languages.
  // The rows come in one group per theme, named by the theme.
  function renderHypSubs(hyp, info) {
    const tested = hyp.languages.filter((row) => row.tested);
    const groups = [];
    let group = null;
    hyp.subfields.forEach((sub, index) => {
      if (!group || group.dataset.corner !== sub.corner) {
        const theme = manifest.corners.find((item) => item.id === sub.corner);
        const head = `num-hyp-group-${groups.length}`;
        group = el(
          "div",
          { class: "num-subs-group", role: "group", "aria-labelledby": head, "data-corner": sub.corner },
          el("p", { class: "num-subs-head", id: head }, theme ? theme.label : sub.corner),
        );
        groups.push(group);
      }
      const named = info.sub_named[index];
      const typical = median(tested.map((row) => row.sub_named[index] / sub.total));
      const fill = el("i", { class: `sub-${sign(sub.corner)}` });
      fill.style.width = `${(named / sub.total) * 100}%`;
      const tick = el("b", { class: "num-med" });
      tick.style.left = `calc(${typical * 100}% - 1px)`;
      const button = el(
        "button",
        { type: "button", class: "num-subrow", "data-sub": sub.id, "aria-pressed": String(sub.id === hypPick.sub), "aria-controls": "num-hyp-detail" },
        el("span", {}, sub.name),
        " ",
        el("span", { class: "num-subbar", "aria-hidden": "true" }, fill, tick),
        el("span", { class: "num-subnum" }, `${number(named)} of ${number(sub.total)}`),
        el("span", { class: "num-sr" }, ` named; median of the tested languages ${whole(typical)}`),
      );
      button.addEventListener("click", () => {
        hypPick.sub = sub.id;
        renderHypPanel(hyp, false);
        button.scrollIntoView({ block: "nearest" });
      });
      group.append(button);
    });
    $("num-hyp-detail-slot").append($("num-hyp-detail"));
    $("num-hyp-subs").replaceChildren(...groups);
  }

  // Wide screens show the words beside the rows; narrow ones open them under the row that was picked.
  const hypWide = matchMedia("(min-width: 44rem)");

  function placeHypDetail() {
    const detail = $("num-hyp-detail");
    const pressed = $("num-hyp-subs").querySelector('[aria-pressed="true"]');
    if (hypWide.matches || !pressed) $("num-hyp-detail-slot").append(detail);
    else pressed.after(detail);
  }

  function renderHypWordList(hyp, info) {
    const index = hyp.subfields.findIndex((sub) => sub.id === hypPick.sub);
    const sub = hyp.subfields[index];
    // Set only when it changes: the title is announced to screen readers when it does.
    const title = `${sub.name} · ${number(info.sub_named[index])} of ${number(sub.total)} named`;
    if ($("num-hyp-sub-title").textContent !== title) $("num-hyp-sub-title").textContent = title;
    const list = $("num-hyp-words");
    if (!hypWords) {
      list.setAttribute("aria-busy", "true");
      list.replaceChildren();
      return;
    }
    list.removeAttribute("aria-busy");
    const words = hypWords.words[info.code] || {};
    const items = Object.entries(hypWords.concepts)
      .filter(([id, facts]) => facts[0] === index && words[id])
      .map(([id, [, label, auto, namedBy]]) => ({ id, label, auto, namedBy, word: words[id] }))
      .sort((a, b) => b.namedBy - a.namedBy || a.label.localeCompare(b.label, "en"));
    if (!items.length) {
      list.replaceChildren(el("li", { class: "num-empty" }, "No word shown here so far. A gap describes the index, not the language."));
      return;
    }
    list.replaceChildren(
      ...items.map((item) => {
        const [word, status, packed] = item.word;
        return el(
          "li",
          {},
          dictionaryLink(word, packed, info.code),
          conceptRef(item.id, item.label, item.auto),
          el("span", { class: "num-wmeta" }, `named by ${number(item.namedBy)} languages`, status ? ` · ${manifest.statuses[status]}` : ""),
        );
      }),
    );
  }

  // A new language redraws the summary and the rows; a new subfield only moves the pick and swaps the words,
  // so the focus stays on the row that was pressed.
  function renderHypPanel(hyp, languageChanged = true) {
    const info = hyp.languages.find((row) => row.code === hypPick.lang) || hyp.languages[0];
    if (!hyp.subfields.some((sub) => sub.id === hypPick.sub)) hypPick.sub = hyp.subfields[0].id;
    if (languageChanged) {
      renderHypSummary(hyp, info);
      renderHypSubs(hyp, info);
    } else {
      for (const button of $("num-hyp-subs").querySelectorAll("button")) button.setAttribute("aria-pressed", String(button.dataset.sub === hypPick.sub));
    }
    placeHypDetail();
    renderHypWordList(hyp, info);
  }

  function watchHypWords(hyp) {
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        loadIndexFile(manifest, "hypothesis-words.json")
          .then((words) => {
            hypWords = words;
            renderHypPanel(hyp, false);
          })
          .catch((error) => {
            console.error(error);
            const list = $("num-hyp-words");
            list.removeAttribute("aria-busy");
            list.replaceChildren(el("li", { class: "num-empty" }, "The words could not be loaded. Please reload the page to try again."));
          });
      },
      { rootMargin: "600px 0px" },
    );
    observer.observe($("num-hyp-words-section"));
  }

  async function renderHypothesis() {
    let hyp;
    try {
      hyp = await loadIndexFile(manifest, "hypothesis.json");
    } catch (error) {
      console.error(error);
      for (const node of document.querySelectorAll('[data-hyp="verdict"]')) node.textContent = "not available";
      $("num-hyp-why").replaceChildren("The test results could not be loaded. Please reload the page to try again.");
      return;
    }
    fillHypothesis(hyp);
    renderHypScatter(hyp);
    renderHypStrip(hyp);
    renderHypNull(hyp, "culture");
    renderHypNull(hyp, "grammar");
    renderHypChecks(hyp);
    renderHypTable(hyp);
    fillHypPicker(hyp);
    renderHypPanel(hyp);
    // From here on, a new language or subfield is announced; the first fill above is not.
    $("num-hyp-summary").setAttribute("aria-live", "polite");
    $("num-hyp-sub-title").setAttribute("aria-live", "polite");
    hypWide.addEventListener("change", placeHypDetail);
    watchHypWords(hyp);
  }

  /* Tabs */

  const rendered = new Set(["hypothesis", "overview"]);

  function showTab(name, keepAddress = false) {
    const tab = TABS.includes(name) ? name : "hypothesis";
    for (const id of TABS) $(`num-${id}`).hidden = id !== tab;
    for (const button of document.querySelectorAll(".num-tab")) button.setAttribute("aria-selected", String(button.dataset.tab === tab));
    if (!keepAddress) {
      const url = new URL(location.href);
      url.hash = tab === "hypothesis" ? "" : tab;
      history.replaceState(null, "", url);
    }
    if (!rendered.has(tab)) {
      rendered.add(tab);
      if (tab === "language") renderLanguage();
      if (tab === "core") renderCore();
    }
  }

  function wireTabs() {
    const buttons = [...document.querySelectorAll(".num-tab")];
    buttons.forEach((button, index) => {
      button.addEventListener("click", () => showTab(button.dataset.tab));
      button.addEventListener("keydown", (event) => {
        if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
        const next = buttons[(index + (event.key === "ArrowRight" ? 1 : buttons.length - 1)) % buttons.length];
        next.focus();
        showTab(next.dataset.tab);
      });
    });
    $("num-heat").addEventListener("click", (event) => {
      const link = event.target.closest("a[data-lang]");
      if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      setPair(link.dataset.lang, undefined);
      showTab("language");
      $("num-language").scrollIntoView({ block: "start" });
    });
  }

  async function start() {
    try {
      manifest = await loadManifest();
    } catch (error) {
      console.error(error);
      showLoadError();
      return;
    }
    validatePair();
    renderHypothesis();
    renderTiles();
    renderHeat();
    renderScatter();
    renderPlacement();
    renderMix();
    watchReach();
    fillPickers();
    wireTabs();
    const asked = location.hash.slice(1);
    showTab(asked, !TABS.includes(asked));
  }

  start();
})();
