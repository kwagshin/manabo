// Measures what a reader sees in the first HTML of every built page, with
// JavaScript off: visible text, text left after site-wide and per-type
// boilerplate, and error or "coming soon" wording.
// Usage: node scripts/content-audit.mjs [dist] [--json <file>]
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative, resolve, extname } from "node:path";
import { chromium } from "@playwright/test";

const args = process.argv.slice(2);
const jsonIndex = args.indexOf("--json");
const jsonOut = jsonIndex === -1 ? null : args.splice(jsonIndex, 2)[1];
const dist = resolve(args[0] ?? "dist");
const origin = "http://audit.invalid";

const pageTypes = [
  [/^\/$/, "홈"],
  [/^\/kanji\/$/, "한자 도감 목록"],
  [/^\/kanji\/compare\/[^/]+\/$/, "木·林·森 비교"],
  [/^\/kanji\/[^/]+\/$/, "한자 상세"],
  [/^\/reading\/$/, "독해 화면"],
  [/^\/reading\/[^/]+\/$/, "독해 본문"],
  [/^\/learn\/(?:choice\/|words\/|game\/)?$/, "학습 화면"],
  [/^\/book\/$/, "한자 교재"],
  [/^\/(?:about|privacy-policy|copyright|contact)\/$/, "안내 페이지"],
  [/^\/(?:textbook|quiz|quiz\/choice)\/$/, "옛 주소"],
  [/^\/404\.html$/, "404"],
];
const phrases = ["준비중", "준비 중", "불러오지 못했", "다시 시도", "자바스크립트를 켜"];

const typeOf = path => pageTypes.find(([pattern]) => pattern.test(path))?.[1] ?? "기타";
const count = text => [...text.replace(/\s/g, "")].length;
const median = values => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? sorted[Math.floor((sorted.length - 1) / 2)] : 0;
};

function htmlFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return entry.name === "media" || entry.name === "assets" ? [] : htmlFiles(path);
    return entry.name.endsWith(".html") ? [path] : [];
  });
}

function urlPath(file) {
  const name = "/" + relative(dist, file).split("\\").join("/");
  return name.endsWith("/index.html") ? name.slice(0, -"index.html".length) : name;
}

const contentTypes = { ".css": "text/css", ".html": "text/html; charset=utf-8" };

function serve(page) {
  return page.route("**/*", route => {
    const url = new URL(route.request().url());
    const type = contentTypes[extname(url.pathname)] ?? (url.pathname.endsWith("/") ? contentTypes[".html"] : null);
    if (url.origin !== origin || !type) return route.abort();
    const file = join(dist, decodeURIComponent(url.pathname), url.pathname.endsWith("/") ? "index.html" : "");
    // Measure each page itself: old addresses refresh to their new page.
    try { return route.fulfill({ body: readFileSync(file, "utf8").replace(/<meta http-equiv="refresh"[^>]*>/g, ""), contentType: type }); }
    catch { return route.fulfill({ status: 404, body: "" }); }
  });
}

async function measure(files) {
  const browser = await chromium.launch();
  const context = await browser.newContext({ javaScriptEnabled: false });
  const queue = files.map(file => ({ file, path: urlPath(file) }));
  const results = [];
  await Promise.all(Array.from({ length: 6 }, async () => {
    const page = await context.newPage();
    await serve(page);
    for (let item = queue.shift(); item; item = queue.shift()) {
      await page.goto(origin + encodeURI(item.path), { waitUntil: "load" });
      const seen = await page.evaluate(() => ({
        text: document.body.innerText,
        robots: document.querySelector('meta[name="robots"]')?.content ?? "",
        canonical: document.querySelector('link[rel="canonical"]')?.href ?? "",
        description: document.querySelector('meta[name="description"]')?.content ?? "",
      }));
      results.push({ ...item, html: readFileSync(item.file, "utf8"), ...seen });
    }
    await page.close();
  }));
  await browser.close();
  return results.sort((a, b) => a.path.localeCompare(b.path));
}

function audit(pages, sitemap) {
  for (const page of pages) {
    page.type = typeOf(page.path);
    // Swap the page's own key (its kanji, story id) for a placeholder so
    // template sentences that only differ by that key count as boilerplate.
    const key = decodeURIComponent(page.path.split("/").filter(Boolean).at(-1) ?? "");
    page.lines = page.text.split("\n").map(line => line.trim()).filter(Boolean);
    page.normalized = page.lines.map(line => key ? line.replaceAll(key, "□") : line);
  }
  const siteCounts = new Map(), typeCounts = new Map(), typeSizes = new Map();
  for (const page of pages) {
    typeSizes.set(page.type, (typeSizes.get(page.type) ?? 0) + 1);
    for (const line of new Set(page.normalized)) {
      siteCounts.set(line, (siteCounts.get(line) ?? 0) + 1);
      const key = page.type + "\0" + line;
      typeCounts.set(key, (typeCounts.get(key) ?? 0) + 1);
    }
  }
  const siteLimit = Math.ceil(pages.length * 0.05);
  for (const page of pages) {
    const size = typeSizes.get(page.type);
    const typeLimit = size >= 3 ? Math.max(3, Math.ceil(size * 0.05)) : Infinity;
    const common = line => siteCounts.get(line) >= siteLimit || typeCounts.get(page.type + "\0" + line) >= typeLimit;
    page.chars = count(page.text);
    page.uniqueChars = page.lines.filter((_, i) => !common(page.normalized[i])).reduce((sum, line) => sum + count(line), 0);
    page.visiblePhrases = phrases.filter(phrase => page.text.includes(phrase));
    page.sourcePhrases = phrases.filter(phrase => page.html.replace(/<script[\s\S]*?<\/script>/g, "").includes(phrase));
    page.inSitemap = sitemap.has(page.path);
    page.noindex = /noindex/i.test(page.robots);
  }
  const rows = [...typeSizes.keys()].map(type => {
    const group = pages.filter(page => page.type === type);
    const tally = field => {
      const hits = new Map();
      for (const page of group) for (const phrase of page[field]) hits.set(phrase, (hits.get(phrase) ?? 0) + 1);
      return [...hits].map(([phrase, n]) => `${phrase}×${n}`).join(", ") || "없음";
    };
    return {
      type, pages: group.length, inSitemap: group.filter(page => page.inSitemap).length,
      noindex: group.filter(page => page.noindex).length,
      noDescription: group.filter(page => !page.description.trim()).length,
      medianChars: median(group.map(page => page.chars)),
      medianUnique: median(group.map(page => page.uniqueChars)),
      minUnique: Math.min(...group.map(page => page.uniqueChars)),
      visible: tally("visiblePhrases"), source: tally("sourcePhrases"),
    };
  });
  return { rows, siteLimit, sitemapSize: sitemap.size };
}

const sitemap = new Set([...readFileSync(join(dist, "sitemap.xml"), "utf8").matchAll(/<loc>([^<]+)<\/loc>/g)]
  .map(match => decodeURI(new URL(match[1]).pathname)));
const pages = await measure(htmlFiles(dist));
const { rows, siteLimit, sitemapSize } = audit(pages, sitemap);
const table = [
  "| 페이지 유형 | HTML 수 | 사이트맵 | noindex | 설명 없음 | 본문 글자 중앙값 | 고유 글자 중앙값 | 고유 글자 최소 | 보이는 오류·준비중 문구 | 원본 HTML의 문구(숨김 포함) |",
  "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |",
  ...rows.map(row => `| ${row.type} | ${row.pages} | ${row.inSitemap} | ${row.noindex} | ${row.noDescription} | ${row.medianChars} | ${row.medianUnique} | ${row.minUnique} | ${row.visible} | ${row.source} |`),
].join("\n");
console.log(table);
console.log(`\nHTML ${pages.length}개 · 사이트맵 주소 ${sitemapSize}개 · 공통 문구 기준: ${siteLimit}개 이상 페이지에 같은 줄, 또는 같은 유형 페이지의 5%(최소 3개) 이상에 같은 줄`);
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(pages.map(({ html, lines, normalized, ...page }) => page), null, 1));
