import { readFileSync } from "node:fs";
import { mediaCandidates } from "../src/media.js";
import { escapeHtml as escape } from "./html.mjs";

const sampleGlyphs = [..."門問聞関閉開間閑人大足川"];

function sampleCard(row, media, href) {
  const glyph = row["한자"];
  const [line] = mediaCandidates(row, "image2", "card", media);
  const [animation] = mediaCandidates(row, "image1", "card", media);
  const figure = line || animation
    ? `<span class="guide-sample-art"><img class="guide-sample-ml" src="${escape(line || animation)}" width="480" height="480" loading="lazy" decoding="async" alt=""><img class="guide-sample-tcg" src="${escape(animation || line)}" width="480" height="480" loading="lazy" decoding="async" alt=""></span>`
    : "";
  const mnemonic = String(row["풀이"] ?? "").split(/\r?\n/, 1)[0];
  return `<li><a class="guide-sample-card" data-guide-link="${escape(href)}">
    <span class="guide-sample-name"><strong class="guide-sample-glyph" lang="ja">${escape(glyph)}</strong> ${escape(row["훈, 음"])}</span>
    ${figure}<span class="guide-sample-mnemonic">${escape(mnemonic)}</span>
  </a></li>`;
}

function guideSources() {
  const rows = JSON.parse(readFileSync(new URL("../data/source/kanji.json", import.meta.url), "utf8"));
  const media = JSON.parse(readFileSync(new URL("../data/source/media.json", import.meta.url), "utf8"));
  const rowsByGlyph = new Map(rows.map(row => [row["한자"], row]));
  return { media, rowsByGlyph };
}

// Only reuse the small illustrations already on the public homepage.
export function guideArtwork() {
  const { media, rowsByGlyph } = guideSources();
  return glyph => {
    if (!sampleGlyphs.includes(glyph)) throw Error("홈 공개 예시에 없는 한자 " + glyph);
    const [url] = mediaCandidates(rowsByGlyph.get(glyph), "image2", "card", media);
    if (!url) throw Error("공개 예시 그림 누락 " + glyph);
    return url;
  };
}

export async function renderGuideSamples(html) {
  // The material generator creates the catalog's route index before Vite renders the guide.
  const { studyDetailHref } = await import(new URL("../src/study-path.js", import.meta.url));
  const { media, rowsByGlyph } = guideSources();
  const cards = sampleGlyphs.map(glyph => rowsByGlyph.get(glyph)).filter(Boolean)
    .map(row => sampleCard(row, media, studyDetailHref(row["한자"]))).join("\n");

  return html.replace("<!-- guide-sample-cards -->", () => cards);
}
