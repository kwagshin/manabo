import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { createRubyResolver } from "../src/example-ruby.js";
import { mnemonicComponents } from "../src/kanji-components.js";
import { sideRelations } from "../src/starpath-relations.js";
import { mergeKanji } from "./sync-sheets.mjs";
import { mediaSourceId } from "../src/image-sources.js";
import { examplePattern, parseReadings } from "../src/reading-groups.js";
import { levels, normalizeKana } from "../src/jlpt-quiz.js";
import { writeGeneratedFile } from "./generated-file.mjs";
import { readAuthenticatedSheets } from "./sheets-source.mjs";

const han = text => [...new Set(String(text ?? "").match(/[一-鿿]/gu) ?? [])];
const markers = { "㉧": "음", "㉭": "훈", "㉫": "특수" };
const characterReadings = row => [...new Set(parseReadings(row["음, 훈"]).flatMap(group => group.value.split(/[、,\s]+/))
  .filter(r => /^[ぁ-ゖァ-ヶー]+$/u.test(r)).map(normalizeKana))];

// 銀杏 is taught on the 銀 card. Keep the full spelling in both quiz modes,
// but use only 銀 for its study level and lookup while 杏 has no card.
function quizGlyphs(word, characters) {
  return word === "銀杏" && !characters.has("杏") ? ["銀"] : han(word);
}

export function wordLevel(word, characters) {
  const glyphs = quizGlyphs(word, characters);
  if (!glyphs.length || glyphs.some(k => !characters.get(k)?.level)) return null;
  return glyphs.map(k => characters.get(k).level).sort()[0];
}

// The vocabulary export reads raw sheet columns. Reuse the catalog's exact-value
// corrections without overriding more recent edits or the private media columns.
export function correctedWordRows(rows) {
  const fields = { 풀이: "풀이", 예시단어: "예시 단어" };
  const corrections = JSON.parse(readFileSync(new URL("./data-corrections.json", import.meta.url)))
    .filter(({ field }) => Object.hasOwn(fields, field))
    .map(edit => ({ ...edit, field: fields[edit.field] }));
  return mergeKanji(null, rows, corrections);
}

// Only split readings with a reviewed, distinct sense in the book. Short cues
// disambiguate overlapping glosses without rewriting the catalog definitions.
const senseCues = new Map([
  ["本", { ほん: "책", もと: "근본·바탕" }],
  ["今日", { こんにち: "오늘날", きょう: "오늘" }],
  ["銀杏", { いちょう: "은행나무", ぎんなん: "은행 열매" }],
  ["風車", { ふうしゃ: "동력을 얻는 풍차", かざぐるま: "장난감 바람개비" }],
  ["開く", { あく: "뚜껑이 열리다", ひらく: "책을 펼치다" }],
  ["度", { ど: "온도 단위 ‘도’", たび: "번·차례" }],
  ["角", { かど: "모서리", つの: "동물의 뿔" }],
  ["札", { さつ: "지폐", ふだ: "표찰·패" }],
  ["節", { せつ: "글을 나누는 단위 ‘절’", ふし: "대나무의 마디" }],
  ["辛い", { からい: "맵다", つらい: "괴롭다·힘들다" }],
  ["博士", { はくし: "박사 학위(공식 명칭)", はかせ: "한 분야에 밝은 사람" }],
  ["氏", { し: "이름 뒤에 붙이는 ‘씨’", うじ: "성씨·씨족" }],
  ["訳", { やく: "번역", わけ: "이유·사정" }],
  ["弾く", { ひく: "악기를 연주하다", はじく: "손가락으로 튕기다" }],
  ["柄", { がら: "옷감의 무늬", え: "우산 자루", つか: "칼자루" }],
  ["脅かす", { おびやかす: "평화를 위협하다", おどかす: "갑자기 놀라게 하다" }],
  ["臭い", { におい: "냄새", くさい: "냄새가 나다" }],
]);

export function convertWords(rows, report = () => {}) {
  const resolveRuby = createRubyResolver(rows.map(row => ({
    한자: row["한자"], 발음: row["음, 훈"], 예시단어: row["예시 단어"],
  })));
  const characters = new Map(rows.map(row => [row["한자"], {
    k: row["한자"], level: /^JLPT (N[1-5])$/.exec(row["등급"])?.[1], hunEum: row["훈, 음"],
  }]));
  const words = new Map();
  const eligible = Object.fromEntries(levels.map(level => [level, []]));
  const sourcesWithOwnN5 = new Set();
  const log = (reason, row, line) => report({ reason, row: row._row, kanji: row["한자"], line });
  for (const row of rows) {
    const raw = String(row["예시 단어"] ?? "").trim();
    if (!raw) { log("예시 단어 없음", row, raw); continue; }
    let type = "";
    for (const rawLine of raw.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line === "-") continue;
      if (Object.hasOwn(markers, line)) {
        type = markers[line];
        if (type === "특수") log("특수 읽기 구분 표식", row, rawLine);
        continue;
      }
      const match = /^(\S+?)[(（]([～○ぁ-ゖァ-ヶー]+)[)）]\s*(\S.*)$/u.exec(line);
      if (!match || !type) { log("예시 형식 확인", row, rawLine); continue; }
      const [, word, reading, meaning] = match;
      if (!words.has(word)) {
        const level = wordLevel(word, characters);
        words.set(word, { level, examples: new Map(), sources: new Set() });
        if (!level) log(han(word).some(k => !characters.has(k)) ? "미등록 한자 포함" : "급수 없음", row, rawLine);
      }
      const { level, examples, sources } = words.get(word);
      sources.add(row["한자"]);
      if (!level) continue;
      const kana = normalizeKana(reading);
      if (!examples.has(kana)) {
        examples.set(kana, { reading, meaning, type, sourceKanji: new Set(), hasRuby: examplePattern.test(line) });
      }
      examples.get(kana).sourceKanji.add(row["한자"]);
      if (level === "N5") sourcesWithOwnN5.add(row["한자"]);
    }
  }
  const byKanji = new Map(rows.map(row => [row["한자"], row]));
  for (const [word, { level, examples, sources }] of words) {
    if (!level) continue;
    const cues = senseCues.get(word);
    const reviewed = cues ? [...examples.keys()].filter(kana => Object.hasOwn(cues, kana)) : [];
    const split = reviewed.length > 1;
    // Keep all valid readings out of distractors, including standalone readings
    // that occur only in the character's reading column.
    const readings = new Set(examples.keys());
    if (byKanji.has(word)) {
      for (const reading of characterReadings(byKanji.get(word))) readings.add(reading);
    }
    for (const kana of split ? reviewed : [examples.keys().next().value]) {
      const { reading, meaning, type, sourceKanji, hasRuby } = examples.get(kana);
      const entry = { word, reading, meaning, type, level, kanji: quizGlyphs(word, characters).map(k => characters.get(k)),
        sourceKanji: [...(split ? sourceKanji : sources)], sentence: null };
      if (split) entry.cue = cues[kana];
      if (hasRuby) {
        const parts = resolveRuby(word, reading);
        if (parts.length > 1) entry.ruby = parts;
      }
      const others = [...readings].filter(sound => sound !== kana);
      if (others.length) entry.otherReadings = others;
      eligible[level].push(entry);
    }
  }
  for (const row of rows) {
    if (characters.get(row["한자"]).level === "N5" && !sourcesWithOwnN5.has(row["한자"])) {
      log("순수 N5 예시 없음", row, row["예시 단어"]);
    }
  }
  return { eligible, spellings: [...words.keys()] };
}

// Use the same reviewed parts, extra connections and shape additions as Starpath.
export function spellingData(rows, spellings, catalog, overrides, shapes) {
  const explanations = new Map(catalog.map(row => [row["한자"], row["풀이"]]));
  const glyphs = {};
  for (const row of rows) {
    const k = row["한자"];
    let parts = mnemonicComponents(row["풀이"] ?? explanations.get(k)).filter(ch => ch !== k);
    const correction = overrides.parts[k];
    if (correction && [...new Set(correction.sheet)].join("") === parts.join("")) parts = correction.game;
    const related = new Set(han(row["마나보 제안 연관 한자"]).filter(ch => ch !== k));
    const components = new Set(parts);
    function connect(ch, kind) {
      (sideRelations.has(kind) ? related : components).add(ch);
    }
    for (const [ch, [kind]] of Object.entries(overrides.links[k] ?? {})) connect(ch, kind);
    for (const ch of shapes[k]?.add ?? []) connect(ch, shapes[k].relations?.[ch]);
    glyphs[k] = {
      level: /^JLPT (N[1-5])$/.exec(row["등급"])?.[1] ?? "",
      readings: characterReadings(row),
      parts: [...components],
      related: [...related],
    };
  }
  return { glyphs, spellings };
}

// Some isolated shapes have fewer than three related substitutions. Compare the
// actual still stroke silhouettes offline; ship only the nearest familiar glyphs.
async function addVisualNeighbors(dictionary, catalog, media, publicDir) {
  const samples = [];
  for (const row of catalog) {
    const k = row["한자"], level = dictionary.glyphs[k]?.level;
    if (!level) continue;
    const url = media.items.stroke[mediaSourceId(row["움직이는 획순"])]?.detail?.url;
    if (!/^\/media\/stroke\/[\da-f]{64}\.svg$/.test(url ?? "")) continue;
    const svg = readFileSync(join(publicDir, url), "utf8");
    const still = svg.match(/<path\b[^>]*\bclass="still"[^>]*\/>/)?.[0];
    const viewBox = svg.match(/\bviewBox="([\d.\s-]+)"/)?.[1];
    if (!still || !viewBox) continue;
    const image = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="${viewBox}">${still}</svg>`);
    const pixels = await sharp(image).flatten({ background: "white" }).resize(12, 12).greyscale().raw().toBuffer();
    samples.push({ k, level, pixels, strokes: row["획"] });
  }
  if (!samples.length) throw Error("획순 SVG에서 완성된 글자 모양을 읽지 못했습니다.");
  const existing = new Set(dictionary.spellings);
  for (const a of samples) {
    const distances = [];
    for (const b of samples) {
      if (a.k === b.k || levels.indexOf(b.level) > levels.indexOf(a.level)) continue;
      let distance = 80 * (a.strokes - b.strokes) ** 2;
      for (let i = 0; i < a.pixels.length; i++) distance += (a.pixels[i] - b.pixels[i]) ** 2;
      distances.push({ k: b.k, distance });
    }
    const nearest = distances.sort((a, b) => a.distance - b.distance).map(item => item.k);
    dictionary.glyphs[a.k].similar = [...new Set([...nearest.slice(0, 8), ...nearest.filter(k => !existing.has(k)).slice(0, 6)])];
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = new URL("../", import.meta.url);
  const read = path => JSON.parse(readFileSync(path, "utf8"));
  const input = process.argv.slice(2);
  if (input.length && (input.length !== 2 || input[0] !== "--input")) {
    throw Error("사용법: npm run data:jlpt [-- --input <도감 DB 행 JSON>]");
  }
  const rows = input.length ? read(input[1]) : (await readAuthenticatedSheets({
    credentials: process.env.GOOGLE_DRIVE_SERVICE_ACCOUNT_JSON,
    spreadsheetId: process.env.MANABO_SHEETS_SPREADSHEET_ID,
    kanjiOnly: true,
  })).kanji;
  if (!rows.length || rows.some(r => !r["한자"] || !Number.isInteger(r._row) || !Object.hasOwn(r, "예시 단어"))
      || new Set(rows.map(r => r["한자"])).size !== rows.length) throw Error("도감 DB 행과 원본 행 번호를 확인하세요.");
  const corrected = correctedWordRows(rows);
  const { eligible, spellings } = convertWords(corrected, item => {
    // Public CI logs only need the source row and reason, never the raw sheet text.
    const { reason, row } = item;
    console.warn(JSON.stringify(process.env.GITHUB_ACTIONS ? { reason, row } : item));
  });
  const catalog = read(new URL("data/source/kanji.json", root));
  const dictionary = spellingData(corrected, spellings, catalog,
    read(new URL("previews/starpath/data/overrides.json", root)), read(new URL("previews/starpath/data/shapes.json", root)).shapes);
  await addVisualNeighbors(dictionary, catalog, read(new URL("data/source/media.json", root)), fileURLToPath(new URL("public/", root)));
  const directory = fileURLToPath(new URL("public/data/jlpt-words/", root));
  const counts = Object.fromEntries(levels.map(level => [level, eligible[level].length]));
  if (levels.some(level => !counts[level])) throw Error("한 개 이상의 급수에 단어가 없습니다.");
  mkdirSync(directory, { recursive: true });
  for (const [name, data] of Object.entries({ ...eligible, spelling: dictionary, counts })) {
    writeGeneratedFile(join(directory, name + ".json"), JSON.stringify(data) + "\n");
  }
  console.log(JSON.stringify({ uniqueWords: spellings.length, counts }));
}
