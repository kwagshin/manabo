export const normalizeKana = value => value.normalize("NFC").replace(/[ァ-ヶ]/gu,
  ch => String.fromCharCode(ch.charCodeAt(0) - 0x60));

export function readingQuery(value) {
  const kana = normalizeKana((value || "").trim().normalize("NFKC"));
  return /^[ぁ-ゖー]+$/u.test(kana) ? kana : "";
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
