import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { deflateRawSync } from "node:zlib";
import { starGraph } from "./graph.mjs";
import { makeReadingIndex, readBookNumbers } from "../../../scripts/kanji-list-data.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
function arg(name) {
  const index = process.argv.indexOf(name);
  return index === -1 ? undefined : process.argv[index + 1];
}
const src = arg("--src") || process.env.MANABO_DATA_DIR || path.resolve(root, "../../data/source");
const read = name => JSON.parse(readFileSync(path.join(src, name), "utf8"));
const rows = read("kanji.json");
const nodes = starGraph(rows, read("media.json"));
const web = process.argv.includes("--web");
const output = arg("--out") || path.join(root, "dist", web ? "web.html" : "starpath.html");
function offlineData() {
  const numbers = readBookNumbers();
  const payload = { nodes: [...nodes.values()].map(d => ({ ...d, n: numbers.get(d.k) })), readings: makeReadingIndex(rows) };
  return deflateRawSync(JSON.stringify(payload)).toString("base64");
}
const offline = web ? null : offlineData();
const extras = [...nodes.values()].filter(d => d.ext).map(d => d.k).join("");
let html = readFileSync(path.join(root, "src/template.html"), "utf8");
for (const [marker, value] of [
  ["/*THEME_TOGGLE_CSS*/", readFileSync(new URL("../../../src/theme-toggle.css", import.meta.url), "utf8")],
  ["/*READING_SEARCH*/", readFileSync(new URL("../../../src/reading-search.js", import.meta.url), "utf8").replace(/^export /gm, "")],
  ["/*STARPATH_RELATIONS*/", readFileSync(new URL("../../../src/starpath-relations.js", import.meta.url), "utf8").replace(/^export /gm, "")],
  ["/*OFFLINE_NODES*/", JSON.stringify(offline)], ["/*EXTRA_GLYPHS*/", JSON.stringify(extras)],
]) {
  if (html.split(marker).length !== 2) throw Error("템플릿 자리표시 " + marker);
  html = html.replace(marker, () => value);
}
mkdirSync(path.dirname(output), { recursive: true });
writeFileSync(output, html);
console.log(`별길 ${nodes.size}자 검증 · ${web ? "웹" : "파일용"} ${Math.round(Buffer.byteLength(html)/1024)}KB`);
