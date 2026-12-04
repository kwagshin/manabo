import { mkdirSync, readFileSync, readdirSync, unlinkSync } from "node:fs";
import { examplePattern, parseExamples, parseReadings } from "../src/reading-groups.js";
import { characterDetailPath, studyDetailHref, studyDirectory } from "../src/study-path.js";
import { mediaCandidates, strokeMediaEntry } from "../src/media.js";
import { mediaSourceId } from "../src/image-sources.js";
import { starGraph, searchRows } from "../previews/starpath/scripts/graph.mjs";
import { relationLabels, sideRelations } from "../src/starpath-relations.js";
import { directoryRows } from "../src/material-directory-data.js";
import { writeGeneratedFile } from "./generated-file.mjs";
import { escapeHtml as e } from "./html.mjs";

export const comparisonPath = "kanji/compare/trees";
export const characterPath = characterDetailPath;

const treeNotes = [
  "가운데 줄기에서 가지와 뿌리가 뻗습니다.",
  "왼쪽 木의 마지막 획을 짧게 씁니다.",
  "위의 木을 쓴 뒤, 아래의 두 木을 왼쪽부터 씁니다.",
];
const captionHtml = ["나무 한 그루", '나란히 선 <span class="tree-count">두(2)</span> 그루', '위아래로 모인 <span class="tree-count">세(3)</span> 그루'];
const nativeWords = ["木（き） 나무", "林（はやし） 숲", "森（もり） 숲"];

function stroke(row, media) {
  const ch = e(row["한자"]);
  const [url, ...fallbacks] = mediaCandidates(row, "stroke", "detail", media);
  if (!url) return "<p>등록된 획순이 없어요.</p>";
  const recovery = '<div class="entry-art-error" data-stroke-error hidden><p role="status">획순을 불러오지 못했어요.</p><button type="button">다시 시도</button></div>';
  if (strokeMediaEntry(row, url, media)?.strokeTheme !== "explicit") {
    return `<img class="entry-stroke entry-static-stroke" data-media-fallbacks="${e(JSON.stringify(fallbacks))}" src="${e(url)}" alt="${ch} 획순" width="192" height="192">${recovery}`;
  }
  return `<picture data-entry-stroke="${e(url)}"><source media="(prefers-reduced-motion: reduce)" srcset="${e(url)}?view=light-still#light-still"><img class="entry-stroke" data-media-fallbacks="${e(JSON.stringify(fallbacks))}" src="${e(url)}#light" alt="${ch} ${e(row["획"])}획의 번호와 쓰는 순서" width="192" height="192"></picture>${recovery}`;
}

function art(row, media, compact) {
  const [card] = mediaCandidates(row, "image1", "card", media);
  const tcg = mediaCandidates(row, "image1", "detail", media);
  if (![card, tcg[0]].every(url => url?.startsWith("/media/image1/"))) throw Error("암기 그림 누락: " + row["한자"]);
  if (compact) return `<img class="entry-art" data-media-fallbacks="${e(JSON.stringify(tcg.filter(url => url !== card)))}" width="480" height="480" src="${e(card)}" alt="${e(row["한자"])}의 모양과 뜻을 연결한 암기 그림">`;
  const ml = mediaCandidates(row, "image2", "detail", media);
  const selected = ml.length ? ml : tcg;
  function srcset(kind, field) {
    const entry = media?.items?.[kind]?.[mediaSourceId(row[field])];
    const variants = [entry?.card, entry?.detail];
    const path = new RegExp(`^/media/${kind}/[a-f0-9]{64}\\.webp$`);
    if (variants.some(item => !path.test(item?.url ?? "") || !Number.isSafeInteger(item.width) || item.width < 1)) return "";
    if (variants[0].width === variants[1].width) return "";
    return variants.map(item => `${item.url} ${item.width}w`).join(", ");
  }
  const mlSrcset = srcset("image2", "이미지 2");
  const tcgSrcset = srcset("image1", "이미지 1");
  const selectedSrcset = ml.length ? mlSrcset : tcgSrcset;
  const img = `<img class="entry-art" data-art-candidates="${e(JSON.stringify(selected))}" width="960" height="960" src="${e(selected[0])}"${selectedSrcset ? ` srcset="${e(selectedSrcset)}" sizes="(max-width: 640px) calc((100vw - 96px) / 2), 255px"` : ""} alt="${e(row["한자"])}의 모양과 뜻을 연결한 암기 그림">`;
  const toggle = ml.length ? `<button class="entry-art-switch" type="button" role="switch" aria-label="애니 그림 보기" aria-checked="false" data-ml="${e(JSON.stringify(ml))}" data-tcg="${e(JSON.stringify(tcg))}" data-ml-srcset="${e(mlSrcset)}" data-tcg-srcset="${e(tcgSrcset)}"><span class="entry-art-label-a">심플</span><span class="entry-art-switch-track" aria-hidden="true"><span></span></span><span class="entry-art-label-b">애니</span></button>` : "";
  const recovery = `<div class="entry-art-error" data-art-error hidden><p role="status"></p><button type="button" data-art-retry>다시 시도</button>${toggle ? '<button type="button" data-art-other>애니로 보기</button>' : ''}</div>`;
  return `<a class="entry-zoom" data-entry-zoom href="${e(selected[0])}" aria-label="${e(row["한자"])} 암기 이미지 크게 보기">${img}</a>${recovery}<figcaption class="entry-art-caption">${toggle}</figcaption>`;
}

function linkedText(text, known, current = "") {
  return Array.from(String(text ?? ""), ch => {
    if (ch === current || !known.has(ch)) return e(ch);
    const target = studyDetailHref(ch);
    return `<a lang="ja" data-study-kanji="${e(ch)}" href="${e(target)}" aria-label="${e(ch)} 간단 정보 보기" aria-haspopup="dialog" aria-expanded="false">${e(ch)}</a>`;
  }).join("");
}

function words(row, block, linkText) {
  return parseExamples(row["예시단어"]).map(group => {
    const items = group.items.map(line => {
      // The source also uses placeholders in readings, e.g. ○○郡(○○ぐん).
      const match = line.match(examplePattern) || line.match(/^([^()（）]+)[(（]([～○]+[ぁ-ゖァ-ヶー]+)[)）](.*)$/u);
      if (!match) return `<li>${linkText(line)}</li>`;
      const [, word, reading, gloss] = match;
      const parts = block.ruby[JSON.stringify([word, reading])] ?? [{ text: word, reading }];
      const wordHtml = parts.map(part => part.reading
        ? `<ruby>${linkText(part.text)}<rp>(</rp><rt>${e(part.reading)}</rt><rp>)</rp></ruby>`
        : linkText(part.text)).join("");
      return `<li><span class="example-word" lang="ja">${wordHtml}</span><span>${linkText(gloss.trim())}</span></li>`;
    }).join("");
    return `<section><h3>${e(group.label)}</h3><ul class="entry-words">${items}</ul></section>`;
  }).join("");
}

const containingLimit = 40;
const gameLink = (glyph, text) => `<a href="/learn/game/#${encodeURIComponent(glyph)}" target="_blank" rel="noopener noreferrer">${text}<span class="entry-new-window"> (새 창)</span></a>`;

// Mirrors what the Starpath game shows for the same node: pieces, side relations and the characters containing it.
function relatedGame(node, nodes, known, neighbours) {
  const ch = node.k;
  const kind = (info, glyph) => info[glyph]?.[0];
  const item = (glyph, label = "") => {
    const text = `<span lang="ja">${e(glyph)}</span>${nodes.get(glyph).h ? " " + e(nodes.get(glyph).h) : ""}${label ? ` <small>${e(label)}</small>` : ""}`;
    if (glyph === ch) return `<li aria-current="true"><span>${text}</span></li>`;
    return known.has(glyph) ? `<li><a data-study-kanji="${e(glyph)}" href="${e(studyDetailHref(glyph))}">${text}</a></li>` : `<li><span>${text}</span></li>`;
  };
  const group = (id, title, items, after = "") => items.length
    ? `<h3 id="${id}">${title}</h3><ul class="entry-relations" aria-labelledby="${id}">${items.join("")}</ul>${after}` : "";
  const note = (label, text) => `<p class="entry-relation-note">${label ? `<b>${e(label)}</b> ` : ""}${e(text)}</p>`;

  const parts = node.c.filter(k => !sideRelations.has(kind(node.downInfo, k)) && kind(node.downInfo, k) !== "overlap")
    .map(k => item(k, kind(node.downInfo, k) && kind(node.downInfo, k) !== "corrected" ? relationLabels[kind(node.downInfo, k)] : ""));
  const partNotes = [node.radical && note("부수", node.radical), ...Object.entries(node.downInfo)
    .filter(([, [relation]]) => relation === "overlap").map(([glyph, [relation, text]]) => note(relationLabels[relation], `${glyph} · ${text}`))];
  const sides = Object.entries({ ...node.downInfo, ...node.upInfo });
  const sideGroups = [...sideRelations].map(relation => {
    const glyphs = sides.filter(([, [k]]) => k === relation).map(([glyph]) => glyph);
    const after = glyphs.map(glyph => (kind(node.downInfo, glyph) === "form" ? note("", node.downInfo[glyph][1]) : "") +
      (node.formCounts?.[glyph] ? `<p>${gameLink(glyph, `<span lang="ja">${e(glyph)}</span> 꼴로 들어간 한자 ${node.formCounts[glyph]}자 보기`)}</p>` : "")).join("");
    return group(`relation-${relation}`, relationLabels[relation], glyphs.map(glyph => item(glyph)), after);
  });
  const containing = node.up.filter(k => !sideRelations.has(kind(node.upInfo, k)));
  const allContaining = containing.length > containingLimit
    ? `<p>${gameLink(ch, `이 조각이 들어간 한자 ${containing.length}자 모두 한자 별길에서 보기`)}</p>` : "";
  const scopes = neighbours.map(({ key, value, glyphs }) => `<li><a href="${studyDirectory}?${key}=${encodeURIComponent(value)}">${e(value)} 한자 모아 보기</a>
      <ul class="entry-relations" aria-label="${e(value)} 상용한자순">${glyphs.map(glyph => item(glyph)).join("")}</ul></li>`);
  return `<section class="entry-section entry-related"><h2>관련 한자</h2>
    <a class="entry-starpath-link" href="/learn/game/#${encodeURIComponent(ch)}" target="_blank" rel="noopener noreferrer"><span><span lang="ja">${e(ch)}</span>의 한자 별길 펼쳐보기</span> <span aria-hidden="true">↗</span><span class="entry-new-window"> (새 창)</span></a>
    <p><span lang="ja">${e(ch)}</span>에서 시작해 이 한자를 이루는 조각과 그 조각이 들어간 다른 한자를 따라가 보세요.</p>
    <p class="entry-starpath-guide">홈페이지 상단, [한자 학습] - [한자 별길]로 바로 찾아갈 수 있어요.</p>
    ${group("relation-parts", "이 한자를 이루는 조각", parts)}${partNotes.filter(Boolean).join("")}
    ${sideGroups.join("")}
    ${group("relation-up", "이 조각이 들어간 한자", containing.slice(0, containingLimit).map(k => item(k)), allContaining)}
    ${scopes.length ? `<h3 id="relation-neighbors">같은 범위의 이웃 한자</h3><ul class="entry-neighbor-groups" aria-labelledby="relation-neighbors">${scopes.join("")}</ul>` : ""}</section>`;
}

function categoryLinks(row) {
  const grade = row["학년"];
  const shortGrade = String(grade ?? "").replace(/^(초등학교|중학|고교)\s*(\d+)(?:학년)?$/, (_, school, year) => school[0] + year);
  const categories = [
    ["jlpt", row["등급"], row["등급"]],
    ["grade", row["학년"], row["학년"]],
    ["strokes", row["획"], `${row["획"]}획`],
  ];
  return categories.filter(([, value]) => value !== "" && value != null).map(([key, value, label]) => {
    const text = key === "grade" && shortGrade !== grade
      ? `<span class="grade-full">${e(label)}</span><span class="grade-short">${e(shortGrade)}</span>`
      : e(label);
    return `<a href="${studyDirectory}?${key}=${encodeURIComponent(value)}" aria-label="${e(label)} 한자 모아 보기">${text}</a>`;
  }).join("");
}

function characterEntry(row, media, block, known, bookNumber, related) {
  const ch = row["한자"];
  const ko = row["훈, 음"];
  const linkText = text => linkedText(text, known, ch);
  const readings = parseReadings(row["발음"]).map(part =>
    `<dt>${e(part.label)}</dt><dd lang="ja">${linkText(part.value)}</dd>`).join("");
  const exampleGroups = words(row, block, linkText);
  const title = `${ch} · ${ko}`;
  const bookLabel = bookNumber ? `<p class="entry-book-number">교재 번호 ${bookNumber}</p>` : "";
  const topics = ["암기 풀이", readings && "일본어 읽기", exampleGroups && "예시 단어"].filter(Boolean);
  const note = ch === "機" ? `<p>${linkText("機会와 機械는 둘 다 ")}<span lang="ja">きかい</span>${linkText("로 읽습니다. 기회를 뜻할 때는 会, 기계를 뜻할 때는 械를 씁니다.")}</p>` : "";
  return {
    path: characterPath(ch).slice(1,-1), title, description: `${title}의 ${row["획"]}획 획순을 따라 쓰고 ${topics.join(" · ")}를 확인하세요.`,
    back: '<a data-previous-kanji hidden>← 이전 한자</a>',
    body: `<article class="entry-page" data-entry-kanji="${e(ch)}">${bookLabel}<div class="entry-header"><h1><strong lang="ja">${e(ch)}</strong> <span class="entry-meaning">${e(ko)}</span></h1><nav class="entry-meta" aria-label="학습 범위">${categoryLinks(row)}</nav></div>
      <div class="entry-pair"><figure>${art(row, media, false)}</figure><figure>${stroke(row, media)}<figcaption>획순 · ${e(row["획"])}획</figcaption></figure></div>
      <section class="entry-section"><h2>암기 풀이</h2><p class="entry-explanation">${linkText(row["풀이"])}</p></section>
      ${readings && `<section class="entry-section"><h2>일본어 읽기</h2><dl class="entry-readings">${readings}</dl></section>`}
      ${exampleGroups && `<section class="entry-section">
        <div class="entry-word-header"><h2>예시 단어</h2><p class="study-link-hint">모르는 한자는 눌러 뜻을 확인하세요.</p></div>
        <div class="entry-word-groups">${exampleGroups}</div>${note}
      </section>`}
      ${related}</article>`,
  };
}

export function characterPages(kanji, media, index) {
  // The catalog build generates these blocks first. Reuse its reviewed ruby and
  // ordered component lists exactly as the interactive catalog does.
  const data = new URL("../public/data/", import.meta.url);
  const readData = name => JSON.parse(readFileSync(new URL(name, data), "utf8"));
  const bookNumbers = new Map(index.rows.map(row => [row["한자"], row.bookNumber]));
  const known = new Map(kanji.map(row => [row["한자"], row]));
  if (known.size !== kanji.length) throw Error("도감 원본에 한자가 중복되어 있습니다.");
  const nodes = starGraph(kanji, media);
  const extraDir = new URL("starpath/", data);
  mkdirSync(extraDir, { recursive: true });
  const stale = new Set(readdirSync(extraDir).filter(name => /^[0-9a-f]+\.json$/.test(name)));
  for (const node of nodes.values()) if (node.ext) {
    const name = node.k.codePointAt(0).toString(16) + ".json";
    writeGeneratedFile(new URL(name, extraDir), JSON.stringify(node));
    stale.delete(name);
  }
  for (const name of stale) unlinkSync(new URL(name, extraDir));
  writeGeneratedFile(new URL("search.json", extraDir), JSON.stringify(searchRows(nodes, bookNumbers)));
  const scopeRows = Map.groupBy(directoryRows(kanji, "ministry", true).flatMap(row =>
    [["grade", row["학년"]], ["jlpt", row["등급"]]].filter(([, value]) => value).map(([key, value]) => ({ key, value, ch: row["한자"] }))),
  scope => scope.key + "\0" + scope.value);
  const neighbours = row => [["grade", row["학년"]], ["jlpt", row["등급"]]].filter(([, value]) => value).map(([key, value]) => {
    const glyphs = scopeRows.get(key + "\0" + value).map(scope => scope.ch);
    const index = glyphs.indexOf(row["한자"]);
    return { key, value, glyphs: glyphs.slice(Math.max(0, index - 3), index + 4) };
  });
  const remaining = new Set(known.keys());
  const pages = [];
  for (const id of new Set(index.rows.map(row => row.detailBlock))) {
    const block = readData(`kanji-detail/${index.version}/${id}.json`);
    for (const row of block.rows) {
      const ch = row["한자"];
      if (!remaining.delete(ch)) throw Error("상세 데이터에 없거나 중복된 원본 한자: " + ch);
      const related = relatedGame(nodes.get(ch), nodes, known, neighbours(known.get(ch)));
      const page = characterEntry(known.get(ch), media, block, known, bookNumbers.get(ch), related);
      // Carry just this character's neighborhood on its existing static page.
      // Escape '<' even inside JSON to keep spreadsheet text inert in HTML.
      const neighborhood = JSON.stringify(nodes.get(ch)).replaceAll("<", "\\u003c");
      page.body += `<script type="application/json" id="star-neighborhood">${neighborhood}</script>`;
      pages.push(page);
    }
  }
  if (remaining.size) throw Error("상세 데이터 누락: " + [...remaining].join(" "));
  const compareText = text => linkedText(text, known);
  const panels = ["木", "林", "森"].map((ch, i) => {
    const r = known.get(ch);
    if (!r) throw Error("비교 페이지 한자 누락: " + ch);
    return `<section class="tree-panel"><h2>${compareText(ch)}</h2><p class="tree-meaning">${e(r["훈, 음"])}</p>
      ${art(r, media, true)}<h3>${captionHtml[i]}</h3><p>${compareText(treeNotes[i])}</p><figure>${stroke(r, media)}<figcaption>${e(r["획"])}획</figcaption></figure><p class="tree-reading">${compareText(nativeWords[i])}</p><a class="tree-entry-link" href="${characterPath(ch)}">${ch} 자세히 보기</a></section>`;
  });
  pages.push({
    path: comparisonPath, title: "木·林·森 비교", description: "나무가 한 그루에서 세 그루로 늘어날 때 木·林·森의 모양과 획순, 일본어 읽기를 비교합니다.",
    back: '<a href="/">← 홈</a>',
    body: `<article class="entry-page"><h1 class="tree-comparison-title"><span lang="ja">${compareText("木 · 林 · 森")}</span> 비교</h1><p>${compareText("나무 한 그루를 그린 木이 어디에 몇 번 놓이는지 그림과 획순으로 비교해 보세요.")}</p><div class="tree-panels">${panels.join("")}</div><p>${compareText("林과 森을 함께 쓴 ")}<span lang="ja">${compareText("森林")}（しんりん）</span>은 숲·산림이라는 뜻입니다.</p></article>`,
  });
  return pages;
}
