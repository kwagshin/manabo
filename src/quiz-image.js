const lookups = new Map();

export function quizImageKey(glyph) {
  const characters = typeof glyph === "string" ? Array.from(glyph.trim()) : [];
  if (characters.length !== 1) return "";
  return characters[0].codePointAt(0).toString(16);
}

export function quizImagePath(glyph) {
  const key = quizImageKey(glyph);
  if (!key) return "";
  // A stable set of 64 small buckets replaces one static file per glyph.
  const bucket = (parseInt(key, 16) % 64).toString(16).padStart(2, "0");
  return `/data/quiz-image/${bucket}.json`;
}

export function isQuizImageUrl(value) {
  return typeof value === "string" && /^\/media\/image1\/[a-f0-9]{64}\.webp$/.test(value);
}

async function fetchQuizImageBucket(path) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(path, { signal: controller.signal });
    if (!response.ok) return null;
    const urls = await response.json();
    if (!urls || typeof urls !== "object" || Array.isArray(urls)) return null;
    return Object.entries(urls).every(([key, url]) => /^[a-f0-9]{1,6}$/.test(key) && (url === null || isQuizImageUrl(url))) ? urls : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function quizImageCandidates(row) {
  const path = quizImagePath(row["한자"]);
  if (!path) return [];
  if (!lookups.has(path)) {
    lookups.set(path, fetchQuizImageBucket(path).then(urls => {
      if (!urls) lookups.delete(path);
      return urls;
    }));
  }
  const urls = await lookups.get(path);
  const url = urls?.[quizImageKey(row["한자"])];
  return isQuizImageUrl(url) ? [url] : [];
}
