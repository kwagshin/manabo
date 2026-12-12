import { studyDetailHref } from "./study-path.js";
import { bookNumberQuery, normalizeSearchGlyphs, readingQuery, readingRanks } from "./reading-search.js";

export const directoryPageSize = 96;
export const directoryFields = ["q", "jlpt", "grade", "strokes", "sort"];
export const defaultDirectorySort = "ministry";
export const directorySortNames = [
  ["memory", "마나보 추천순 🔥"], ["ministry", "상용한자순"],
  ["strokes", "획순"], ["sound", "가나다순"],
];

const collator = new Intl.Collator("ko", { sensitivity: "base", numeric: true });
const primaryReading = value => String(value ?? "").trim().split(/\s*[,|/]\s*/)[0];
function compareReading(a, b) {
  const first = primaryReading(a);
  const second = primaryReading(b);
  if (!first || !second) return Number(!first) - Number(!second);
  return collator.compare(first, second);
}
function numberOrInfinity(value) {
  const text = String(value ?? "").trim();
  const n = Number(text);
  return text && Number.isFinite(n) ? n : Infinity;
}
const memoryOrder = (a, b) => numberOrInfinity(a["암기순"]) - numberOrInfinity(b["암기순"]);
const ministryOrder = (a, b) => numberOrInfinity(a["문부성"]) - numberOrInfinity(b["문부성"]) || memoryOrder(a, b);
const strokeOrder = (a, b) => numberOrInfinity(a["획"]) - numberOrInfinity(b["획"]);
const readingOrder = (a, b) => compareReading(a["음"], b["음"]) || compareReading(a["훈"], b["훈"]);
const sorts = new Map([
  ["memory", memoryOrder],
  ["ministry", ministryOrder],
  ["strokes", (a, b) => strokeOrder(a, b) || readingOrder(a, b) || memoryOrder(a, b)],
  ["sound", (a, b) => readingOrder(a, b) || strokeOrder(a, b) || memoryOrder(a, b)],
]);

export function directoryRows(rows, mode = defaultDirectorySort, includeReferences = false) {
  const sort = sorts.has(mode) ? mode : defaultDirectorySort;
  const entries = sort === "ministry" && !includeReferences
    ? rows.filter(row => Number.isFinite(numberOrInfinity(row["문부성"])))
    : rows.slice();
  return entries.sort(sorts.get(sort));
}

function matchesText(row, query, compactLabel) {
  if (compactLabel && row["훈, 음"].split("|").some(label => label.replace(/\s+/g, "") === compactLabel)) return true;
  return [row["한자"], row["훈, 음"], row["훈"], row["음"]]
    .map(value => String(value ?? "").trim()).join(" ").toLowerCase().includes(query);
}

function matchesFilters(row, filters) {
  return (!filters.jlpt || row["등급"] === filters.jlpt)
    && (!filters.grade || row["학년"] === filters.grade)
    && (!filters.strokes || Number(row["획"]) === Number(filters.strokes));
}

export function filterDirectory(rows, filters, orders = new Map(), readings = {}) {
  const query = normalizeSearchGlyphs((filters.q || "").trim().normalize("NFC").toLowerCase());
  const number = bookNumberQuery(query);
  if (number !== null) {
    // A printed number identifies one entry, including reference characters outside the ministry list.
    const row = rows.find(item => item.bookNumber === number);
    return row && matchesFilters(row, filters) ? [row] : [];
  }
  const sort = filters.sort || defaultDirectorySort;
  const orderKey = sort === "ministry" && query ? "ministry-with-reference" : sort;
  if (!orders.has(orderKey)) orders.set(orderKey, directoryRows(rows, sort, !!query));
  const strokeQuery = query.normalize("NFKC").match(/^(\d+)\s*획$/);
  const kana = readingQuery(query);
  const compact = query.replace(/\s+/g, "");
  const ranks = kana ? readingRanks(readings, kana) : null;
  const exactGlyphs = /^\p{Script=Han}{2,}$/u.test(compact) ? new Set(compact) : null;
  const expand = sort === "memory" && query && !strokeQuery && !exactGlyphs && !ranks;
  const matchedCharacters = new Set();
  const direct = [];
  const related = [];

  // In memory order a component can lead only to later entries in the learning sequence.
  for (const row of orders.get(orderKey)) {
    if (ranks) {
      const rank = ranks.get(row["한자"]);
      if (rank !== undefined && matchesFilters(row, filters)) (rank === 0 ? direct : related).push(row);
      continue;
    }
    const matches = exactGlyphs ? exactGlyphs.has(row["한자"]) : !query || (strokeQuery
      ? Number(row["획"]) === Number(strokeQuery[1])
      : matchesText(row, query, compact));
    if (!matches && !(expand && Array.from(row.components || "").some(ch => matchedCharacters.has(ch)))) continue;
    // A filtered-out character can still connect two entries, as in 門 → 間 → 簡.
    if (expand) matchedCharacters.add(row["한자"]);
    if (!matchesFilters(row, filters)) continue;
    if (matches) direct.push(row);
    else related.push(row);
  }
  return direct.concat(related);
}

export const directoryHref = studyDetailHref;

export function directoryMeaning(row) {
  return row["훈, 음"].split(/\s*\|\s*/).join("\n");
}
