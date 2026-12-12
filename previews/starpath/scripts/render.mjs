import { readFileSync } from "node:fs";

export function renderStarpath({ offline = null, extras }) {
  let html = readFileSync(new URL("../src/template.html", import.meta.url), "utf8");
  for (const [marker, value] of [
    ["/*THEME_TOGGLE_CSS*/", readFileSync(new URL("../../../src/theme-toggle.css", import.meta.url), "utf8")],
    ["/*READING_SEARCH*/", readFileSync(new URL("../../../src/reading-search.js", import.meta.url), "utf8").replace(/^export /gm, "")],
    ["/*STARPATH_RELATIONS*/", readFileSync(new URL("../../../src/starpath-relations.js", import.meta.url), "utf8").replace(/^export /gm, "")],
    ["/*OFFLINE_NODES*/", JSON.stringify(offline)], ["/*EXTRA_GLYPHS*/", JSON.stringify(extras)],
  ]) {
    if (html.split(marker).length !== 2) throw Error("템플릿 자리표시 " + marker);
    html = html.replace(marker, () => value);
  }
  return html;
}
