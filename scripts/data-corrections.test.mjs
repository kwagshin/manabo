import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { mergeKanji } from "./sync-sheets.mjs";
import { convertWords, correctedWordRows, spellingData } from "./jlpt-words.mjs";
import { starGraph } from "../previews/starpath/scripts/graph.mjs";
import { starMapRelations } from "../src/starpath-relations.js";

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const corrections = read("./data-corrections.json");
const rows = read("../data/source/kanji.json");

test("catalog and vocabulary apply the same editorial fixes only to the original text", () => {
  const fields = { 풀이: "풀이", 예시단어: "예시 단어" };
  const keys = new Set();
  for (const { kanji, field, sourceValue, value } of corrections) {
    const key = kanji + field;
    assert.ok(!keys.has(key), key);
    keys.add(key);
    if (!Object.hasOwn(fields, field)) continue;
    for (const [before, after] of [[sourceValue, value], [value, value], ["새 원고", "새 원고"]]) {
      const source = { 한자: kanji, [field]: before };
      assert.equal(mergeKanji([], [source], corrections)[0][field], after, key);
      const sheetField = fields[field];
      const raw = { 한자: kanji, [sheetField]: before };
      assert.equal(correctedWordRows([raw])[0][sheetField], after, key);
      assert.equal(raw[sheetField], before);
    }
  }
});

test("published spelling parts agree with Starpath and exclude side comparisons", () => {
  const nodes = starGraph(rows, read("../data/source/media.json"));
  const { glyphs } = spellingData(rows, [], rows,
    read("../previews/starpath/data/overrides.json"), read("../previews/starpath/data/shapes.json").shapes);
  const published = read("../public/data/jlpt-words/spelling.json").glyphs;
  for (const [k, entry] of Object.entries(glyphs)) {
    const expected = [...new Set(starMapRelations(nodes.get(k)).pieces)];
    assert.deepEqual(entry.parts, expected, k);
    assert.deepEqual(published[k].parts, expected, k);
    for (const peer of entry.related) assert.ok(published[k].related.includes(peer), k + peer);
  }
  for (const [k, parts] of Object.entries({ 固: "囗古", 預: "頁予", 汁: "十氵", 賜: "貝易", 瘍: "疒昜", 結: "糸吉", 喜: "壴口" })) {
    assert.deepEqual(published[k].parts, [...parts], k);
  }
  assert.ok(published["周"].related.includes("吉"));
  assert.ok(published["卵"].related.includes("卯"));
});

test("all published JLPT words and readings match the corrected catalog", () => {
  // Sheet order determines the primary reading when a word appears more than once.
  const { glyphs, spellings } = read("../public/data/jlpt-words/spelling.json");
  const byKanji = new Map(rows.map(row => [row.한자, row]));
  assert.equal(Object.keys(glyphs).length, byKanji.size);
  const source = Object.keys(glyphs).map(k => {
    const row = byKanji.get(k);
    assert.ok(row, k);
    return { ...row, "음, 훈": row.발음, "예시 단어": row.예시단어 };
  });
  const result = convertWords(source);
  assert.deepEqual(result.spellings, spellings);
  const counts = read("../public/data/jlpt-words/counts.json");
  for (const [level, entries] of Object.entries(result.eligible)) {
    const published = read("../public/data/jlpt-words/" + level + ".json");
    assert.equal(published.length, entries.length, level);
    assert.equal(counts[level], entries.length, level);
    entries.forEach((entry, index) => assert.deepEqual(published[index], entry, level + " " + entry.word));
  }
});
