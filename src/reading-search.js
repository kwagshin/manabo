export const normalizeKana = value => value.normalize("NFC").replace(/[ァ-ヶ]/gu,
  ch => String.fromCharCode(ch.charCodeAt(0) - 0x60));

export function readingQuery(value) {
  const kana = normalizeKana((value || "").trim().normalize("NFKC"));
  return /^[ぁ-ゖー]+$/u.test(kana) ? kana : "";
}

// Search only. Keep the printed glyph and its book number as the canonical entry.
const searchVariants = new Map([["頰", "頬"], ["𠮟", "叱"], ["剝", "剥"], ["填", "塡"]]);
export function normalizeSearchGlyphs(value) {
  return Array.from(value, glyph => searchVariants.get(glyph) ?? glyph).join("");
}

export function readingRanks(index, kana) {
  const matches = new Map();
  for (const glyph of index[kana] || "") matches.set(glyph, 0);
  for (const glyph of index.examples?.[kana] || "") {
    if (!matches.has(glyph)) matches.set(glyph, 1);
  }
  return matches;
}

export function bookNumberQuery(value) {
  const match = (value || "").trim().normalize("NFKC").match(/^#?(\d+)(?:\s*번)?$/);
  return match ? Number(match[1]) : null;
}

let readingIndexRequest;
export function loadReadingIndex() {
  readingIndexRequest ??= fetch("/data/kana-search.json", { signal: AbortSignal.timeout(10000) })
    .then(response => {
      if (!response.ok) throw Error("일본어 읽기 검색을 불러오지 못했어요.");
      return response.json();
    }).catch(error => { readingIndexRequest = undefined; throw error; });
  return readingIndexRequest;
}
