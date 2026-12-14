import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeKanjiListData } from "./kanji-list-data.mjs";
import { quizImageKey, quizImagePath } from "../src/quiz-image.js";

test("quiz image lookups follow media updates, include supplementary glyphs and drop removed rows", t => {
  const dir = mkdtempSync(join(tmpdir(), "manabo-quiz-images-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const rows = ["共", "𠮷", "森", "儱"].map((glyph, index) => ({
    한자: glyph, "이미지 1": `https://drive.google.com/file/d/source-${index}/view`,
  }));
  const first = `/media/image1/${"a".repeat(64)}.webp`;
  const next = `/media/image1/${"b".repeat(64)}.webp`;
  const images = { "source-0": { detail: { url: first } }, "source-2": { detail: { url: "https://example.org/image.webp" } } };
  function generate() {
    writeFileSync(join(dir, "kanji.json"), JSON.stringify(rows));
    writeFileSync(join(dir, "media.json"), JSON.stringify({ schema: 1, items: { image1: images } }));
    writeKanjiListData(dir);
  }
  const lookup = glyph => JSON.parse(readFileSync(join(dir, quizImagePath(glyph).replace("/data/", "")), "utf8"))[quizImageKey(glyph)];
  // Legacy per-glyph products are removed during the next generation.
  generate();
  writeFileSync(join(dir, "quiz-image", "5171.json"), JSON.stringify(first));
  generate();
  assert.equal(lookup("共"), first);
  assert.equal(lookup("𠮷"), null);
  assert.equal(lookup("森"), null);
  assert.equal(lookup("儱"), null);
  assert.equal(quizImagePath("共"), quizImagePath("儱"));
  assert.equal(readdirSync(join(dir, "quiz-image")).length, 3);
  images["source-0"].detail.url = next;
  images["source-1"] = { detail: { url: first } };
  rows.pop();
  rows.pop();
  generate();
  assert.equal(lookup("共"), next);
  assert.equal(lookup("𠮷"), first);
  assert.deepEqual(readdirSync(join(dir, "quiz-image")).sort(), ["31.json", "37.json"]);
  const shared = JSON.parse(readFileSync(join(dir, "quiz-image", "31.json"), "utf8"));
  assert.equal(Object.hasOwn(shared, quizImageKey("儱")), false);
});
