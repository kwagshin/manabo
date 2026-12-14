import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { mediaSourceId } from "../src/image-sources.js";
import { isQuizImageUrl, quizImageKey, quizImagePath } from "../src/quiz-image.js";
import { createRubyResolver } from "../src/example-ruby.js";
import { mnemonicComponents } from "../src/kanji-components.js";
import { examplePattern, parseExamples, parseReadings } from "../src/reading-groups.js";
import { readingQuery } from "../src/reading-search.js";
import { reviewedKanaExamples } from "./reviewed-kana-examples.mjs";
import { writeGeneratedFile } from "./generated-file.mjs";

const fields = ["암기순", "문부성", "한자", "훈, 음", "훈", "음", "학년", "등급", "획"];
const pickFields = (row, names) => Object.fromEntries(names.map(field => [field, row[field]]));
const numeric = (value) => {
  const raw = String(value ?? "").trim();
  const number = Number(raw);
  return raw && Number.isFinite(number) ? number : Infinity;
};

export function readBookNumbers() {
  const source = readFileSync(new URL("../data/textbook-kanji.md", import.meta.url), "utf8");
  const numbers = new Map();
  const assigned = new Set();
  for (const line of source.trim().split(/\r?\n/)) {
    const entry = /^([1-9]\d*)\.\s+(\p{Script=Han})\s+\S.*$/u.exec(line);
    if (!entry) throw Error("교재 번호표 형식 오류: " + line);
    const number = Number(entry[1]);
    const ch = entry[2];
    if (!Number.isSafeInteger(number) || assigned.has(number) || numbers.has(ch)) {
      throw Error("유효하지 않거나 중복된 교재 번호 또는 한자: " + line);
    }
    assigned.add(number);
    numbers.set(ch, number);
  }
  return numbers;
}

export function makeReadingIndex(rows) {
  const index = Object.create(null);
  // Keep the original lookup keys intact. Both search screens rank example hits
  // below primary readings without disturbing the order within each group.
  index.examples = Object.create(null);
  for (const row of rows) {
    const glyph = row["한자"];
    const readings = parseReadings(row["발음"]).flatMap(group => group.value.split(/[、,\s]+/));
    for (const kana of new Set(readings.map(readingQuery).filter(Boolean))) {
      index[kana] = (index[kana] || "") + glyph;
    }
    for (const group of parseExamples(row["예시단어"])) {
      for (const line of group.items) {
        const match = line.match(examplePattern);
        if (!match || !match[1].startsWith(glyph) || !/^\p{Script=Han}[ぁ-ゖ]+$/u.test(match[1])) continue;
        const kana = readingQuery(match[2]);
        if (reviewedKanaExamples.get(match[1]) !== kana || index[kana]?.includes(glyph)) continue;
        const current = index.examples[kana] || "";
        if (!current.includes(glyph)) index.examples[kana] = current + glyph;
      }
    }
  }
  return index;
}

function writeQuizImageLinks(directory, rows, media) {
  const dir = resolve(directory, "quiz-image");
  mkdirSync(dir, { recursive: true });
  const oldFiles = new Set(readdirSync(dir).filter(name => /^[0-9a-f]+\.json$/.test(name)));
  const buckets = new Map();
  for (const row of rows) {
    const path = quizImagePath(row["한자"]);
    if (!path) continue;
    const name = basename(path);
    const url = media.items.image1?.[mediaSourceId(row["이미지 1"])]?.detail?.url;
    if (!buckets.has(name)) buckets.set(name, {});
    buckets.get(name)[quizImageKey(row["한자"])] = isQuizImageUrl(url) ? url : null;
  }
  for (const [name, urls] of buckets) {
    writeGeneratedFile(resolve(dir, name), JSON.stringify(urls));
    oldFiles.delete(name);
  }
  for (const name of oldFiles) rmSync(resolve(dir, name), { force: true });
}

export function writeKanjiListData(directory = resolve("public/data"), source = directory === resolve("public/data") ? resolve("data/source") : directory) {
  if (source !== directory) writeGeneratedFile(resolve(directory, "stories.json"), readFileSync(resolve(source, "stories.json"), "utf8"));
  const kanjiBytes = readFileSync(resolve(source, "kanji.json"));
  const mediaBytes = readFileSync(resolve(source, "media.json"));
  const rows = JSON.parse(kanjiBytes);
  const media = JSON.parse(mediaBytes);
  const bookNumbers = readBookNumbers();
  writeGeneratedFile(resolve(directory, "kana-search.json"), JSON.stringify(makeReadingIndex(rows)));
  writeQuizImageLinks(directory, rows, media);
  const blockSize = 16;
  const version = createHash("sha256").update(`kanji-detail-fields-v2:${blockSize}\0`)
    .update(kanjiBytes).update(mediaBytes).digest("hex");
  const related = new Map();
  for (const row of rows.slice().sort((a, b) => numeric(a["획"]) - numeric(b["획"]) || numeric(a["암기순"]) - numeric(b["암기순"]))) {
    for (const component of mnemonicComponents(row["풀이"])) {
      if (!related.has(component)) related.set(component, []);
      related.get(component).push(row["한자"].trim());
    }
  }
  const resolveRuby = createRubyResolver(rows);
  const dir = resolve(directory, "kanji-detail", version);
  mkdirSync(dir, { recursive: true });
  for (let offset = 0; offset < rows.length; offset += blockSize) {
    const blockRows = rows.slice(offset, offset + blockSize);
    const ruby = {};
    const components = {};
    for (const row of blockRows) {
      for (const component of mnemonicComponents(row["풀이"])) components[component] = related.get(component);
      for (const group of parseExamples(row["예시단어"])) {
        for (const line of group.items) {
          const match = line.match(examplePattern);
          if (match) ruby[JSON.stringify([match[1], match[2]])] = resolveRuby(match[1], match[2]);
        }
      }
    }
    writeFileSync(resolve(dir, `${offset / blockSize}.json`),
      JSON.stringify({ version, rows: blockRows.map(row => pickFields(row, [...fields, "풀이", "발음", "예시단어"])), ruby, related: components }));
  }
  // Old versions contain source URLs. Keep only the version referenced by the new index.
  const detailsRoot = resolve(directory, "kanji-detail");
  const list = rows.map((row, i) => ({
    ...Object.fromEntries(fields.map(field => [field, row[field]])),
    bookNumber: bookNumbers.get(row["한자"]),
    components: mnemonicComponents(row["풀이"]).filter(ch => ch !== row["한자"]).join(""),
    detailBlock: Math.floor(i / blockSize),
  }));
  writeGeneratedFile(resolve(directory, "study-kanji.json"),
    JSON.stringify(rows.map(row => pickFields(row, ["한자", "훈, 음", "등급", "학년"]))));
  writeGeneratedFile(resolve(directory, "kanji-index.json"), JSON.stringify({ schema: 1, version, rows: list }));
  for (const old of readdirSync(detailsRoot, { withFileTypes: true })) {
    if (old.isDirectory() && /^[a-f0-9]{64}$/.test(old.name) && old.name !== version)
      rmSync(resolve(detailsRoot, old.name), { recursive: true });
  }
}
