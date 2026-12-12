import { renderStarpath } from "../previews/starpath/scripts/render.mjs";

// Sample PDF, pages 3–5 (textbook entries 21–32). Never infer access from a
// query, a range of mutable row numbers, or a character in an example word.
export const sampleCharacters = new Set("大天飲火会今女安一上足下");

// Only carry the short explanations actually visible in this page's popovers.
// No requests for the complete index or for another character page are needed.
export function sampleData(characters, known, star) {
  const lookups = {};
  for (const ch of characters) {
    const row = known.get(ch);
    if (!row) continue;
    lookups[ch] = { meaning: row["훈, 음"], grade: row["학년"], level: row["등급"], strokes: row["획"], note: row["풀이"] };
  }
  const json = JSON.stringify({ lookups, star }).replaceAll("<", "\\u003c");
  return `<script type="application/json" id="sample-data">${json}</script>`;
}

export function sampleStarPage(star, known) {
  const ch = star.k;
  const glyphs = new Set([...star.c, ...star.up, ...Object.keys(star.downInfo), ...Object.keys(star.upInfo)]);
  const extras = [...glyphs].filter(glyph => !known.has(glyph)).join("");
  const html = renderStarpath({ extras })
    .replace(/<link rel="canonical"[^>]*>/, '<meta name="robots" content="noindex, nofollow">')
    .replace("</head>", () => `<link rel="stylesheet" href="/src/styles.css">
      ${sampleData(glyphs, known, star)}
      <script type="module" src="/src/study-lookup.js"></script></head>`)
    .replace(/<form class="star-search"[\s\S]*?<\/form>/, "")
    .replace(/<p class="star-help">.*?<\/p>/, '<p class="star-help">주변 한자의 뜻을 살펴보세요. 가운데 별을 누르면 카드가 열려요.</p>')
    .replace(/<div class="star-night-guide">[\s\S]*?<\/div>/, "");
  return { path: `sample/${ch}/stars`, index: false, html };
}
