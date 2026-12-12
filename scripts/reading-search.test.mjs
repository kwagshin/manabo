import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalizeSearchGlyphs, readingQuery, readingRanks } from "../src/reading-search.js";
import { makeReadingIndex } from "./kanji-list-data.mjs";
import { reviewedKanaExamples } from "./reviewed-kana-examples.mjs";

test("catalog and Starpath use the same four variant spellings, including supplementary characters", () => {
  assert.equal(normalizeSearchGlyphs("頰𠮟剝填"), "頬叱剥塡");
  assert.equal(normalizeSearchGlyphs("頬叱剥塡𥫗"), "頬叱剥塡𥫗");
});

test("catalog examples match only reviewed word/reading pairs and keep primary readings first", () => {
  const index = makeReadingIndex([
    { 한자: "見", 발음: "㉭ みる", 예시단어: "㉭\n見える(みえる) 보이다\n見える(みえる) 보이다\n見つける(みつける) 찾다\n㉧\n意見(いけん) 의견" },
    { 한자: "上", 예시단어: "上げる(あげる) 올리다" },
    { 한자: "聞", 예시단어: "聞こえる(きごえる) 들리다" },
    { 한자: "挙", 발음: "㉭ あげる", 예시단어: "上げる(あげる) 올리다" },
    { 한자: "考", 발음: "㉭ かんがえ", 예시단어: "考え(かんがえ) 생각" },
  ]);
  assert.deepEqual({ ...index.examples }, { みえる: "見", あげる: "上" });
  assert.deepEqual([...readingRanks(index, readingQuery("ｱｹﾞﾙ"))], [["挙", 0], ["上", 1]]);
  assert.deepEqual([...readingRanks(index, readingQuery("ミエル"))], [["見", 1]]);
  assert.deepEqual([...readingRanks({ みる: "見" }, "みる")], [["見", 0]]);
});

test("all reviewed kana examples still have their exact source and are searchable", () => {
  const rows = JSON.parse(readFileSync(new URL("../data/source/kanji.json", import.meta.url)));
  const index = makeReadingIndex(rows);
  for (const [word, kana] of reviewedKanaExamples) {
    const [glyph] = word;
    assert.ok(readingRanks(index, kana).has(glyph), word + " / " + kana);
  }
  assert.deepEqual([...readingRanks(index, "かわり").keys()].sort(), ["代", "変"]);
});
