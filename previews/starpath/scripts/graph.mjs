// Source annotations describe learning connections, not dictionary radicals.
import { readFileSync } from "node:fs";
import { mediaSourceId } from "../../../src/image-sources.js";
import { sideRelations } from "../../../src/starpath-relations.js";

const read = path => JSON.parse(readFileSync(new URL("../data/" + path, import.meta.url), "utf8"));
const overrides = read("overrides.json");
const { shapes } = read("shapes.json");
const grades = ["초등학교 1학년", "초등학교 2학년", "초등학교 3학년", "초등학교 4학년", "초등학교 5학년", "초등학교 6학년", "중학 1", "중학 2", "고교 1", "고교 2", "참고"];
// 漢字ペディア, modern Japanese forms: /sakuin/bushu/detail/8/169 (includes 闘).
// Individual entries /kanji/0006771700 (問), 0006190200 (聞), 0007063400 (欄),
// 0003268000 (潤), 0001134900 (簡). Graph links alone do not determine a radical.
const radicals = { ...Object.fromEntries([..."門間開閉関閣閲閑閥闇闘"].map(k => [k, "門"])),
  問: "口", 聞: "耳", 欄: "木", 潤: "水 (삼수변 氵)", 簡: "竹 (죽관머리 𥫗)", 竹: "竹" };
const otherForms = new Map([["𥫗竹", "죽관머리 𥫗의 본래 꼴은 竹이에요."], ["爫爪", "爫는 爪가 위에 놓일 때 쓰는 꼴이에요."]]);
const alike = new Set(["卵卯"]);
function fromExplanation(text, glyph) {
  const lines = text.split("\n").map(line => [...line.matchAll(/[（(]([^()（）]+)[）)]/g)]
    .flatMap(match => [...match[1]].filter(ch => /\p{Script=Han}/u.test(ch) && ch !== glyph)));
  const parts = glyph === "化" ? [...new Set(lines[0])] : lines[0];
  for (const line of lines.slice(1)) for (const ch of line) if (!parts.includes(ch)) parts.push(ch);
  return parts;
}
function blank(k) {
  return { k, h: "", g: 99, o: 9999, ext: true, c: [], up: [], downInfo: {}, upInfo: {} };
}
export function starGraph(rows, media) {
  const nodes = new Map();
  for (const row of rows) {
    const k = row["한자"], p = row["풀이"];
    const image = media.items.image1[mediaSourceId(row["이미지 1"])]?.card?.url;
    const hash = /^\/media\/image1\/([a-f0-9]{64})\.webp$/.exec(image)?.[1];
    if (!hash || nodes.has(k)) throw Error("별길 그림 누락 또는 중복 한자: " + k);
    const node = { ...blank(k), ext: false, h: row["훈, 음"], g: grades.indexOf(row["학년"]),
      o: Number(row["문부성"]) || 9999, p, i: hash, c: fromExplanation(p, k) };
    if (radicals[k]) node.radical = radicals[k];
    nodes.set(k, node);
  }
  for (const [k, edit] of Object.entries(overrides.parts)) {
    const d = nodes.get(k);
    if (!d || JSON.stringify(d.c) !== JSON.stringify(edit.sheet)) throw Error("시트 부품이 바뀌었습니다: " + k);
    d.c = [...edit.game];
    for (const ch of edit.game) if (!edit.sheet.includes(ch)) d.downInfo[ch] = ["corrected", edit.why];
    if (edit.label) d.correction = { before: edit.sheet, after: edit.game, why: edit.why };
  }
  for (const [k, parts] of Object.entries(overrides.links)) {
    const d = nodes.get(k);
    if (!d) throw Error("게임 연결 대상 없음: " + k);
    for (const part of parts) {
      const pair = k + part;
      d.c.push(part);
      d.downInfo[part] = otherForms.has(pair) ? ["form", otherForms.get(pair)]
        : alike.has(pair) ? ["similar", "모양을 비교하는 연결이에요."] : ["game", "탐색을 위해 추가한 연결이에요."];
    }
  }
  for (const d of [...nodes.values()]) for (const part of d.c) if (!nodes.has(part)) nodes.set(part, blank(part));
  for (const [k, record] of Object.entries(shapes)) {
    const d = nodes.get(k);
    if (!d || !Array.isArray(record.add)) throw Error("모양 연결 대상 없음: " + k);
    for (const part of record.add) {
      if (!nodes.has(part) || d.c.includes(part) || !record.why?.[part]) throw Error("모양 연결 확인 필요: " + k + part);
      d.c.push(part);
      const reason = record.why[part];
      d.downInfo[part] = k === "森" && part === "林" ? ["overlap", "木 세 개 중 두 개를 함께 보면 林이에요."]
        : [reason.includes("닮은") ? "comparison" : "shape", reason];
    }
  }
  for (const d of nodes.values()) for (const part of new Set(d.c)) {
    const child = nodes.get(part);
    child.up.push(d.k);
    if (d.downInfo[part]) child.upInfo[d.k] = d.downInfo[part];
  }
  const done = new Set(), visiting = new Set();
  function verify(k) {
    if (visiting.has(k)) throw Error("아래 부품 순환: " + k);
    if (done.has(k)) return;
    visiting.add(k);
    for (const part of nodes.get(k).c) verify(part);
    visiting.delete(k);
    done.add(k);
  }
  for (const d of nodes.values()) {
    verify(d.k);
    d.up.sort((a,b) => nodes.get(a).g - nodes.get(b).g || nodes.get(a).o - nodes.get(b).o);
    for (const [variant, [kind]] of Object.entries(d.upInfo)) {
      if (kind !== "form") continue;
      const shape = nodes.get(variant);
      const count = shape.up.filter(k => !sideRelations.has(shape.upInfo[k]?.[0])).length;
      if (count) (d.formCounts ??= {})[variant] = count;
    }
  }
  const gate = nodes.get("門");
  if (gate) gate.otherRadicals = gate.up.filter(k => radicals[k] && radicals[k] !== "門")
    .map(k => k + "(" + radicals[k].split(" ")[0] + ")").join(" · ");
  return nodes;
}
export function searchRows(nodes, numbers) {
  return [...nodes.values()].map(({ k, h, g, o, ext }) => ({ k, h, g, o, ext, n: numbers.get(k) }));
}
