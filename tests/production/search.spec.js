import { test, expect } from "@playwright/test";
import { readFileSync, readdirSync } from "node:fs";
import { XMLParser } from "fast-xml-parser";
import { gatedPath } from "../../src/access-code.js";

const site = "https://kanjimanabo.com";
const lessons = ["/tips/", "/tips/onyomi-kunyomi/", "/tips/jlpt-n5/"];
test.use({ storageState: { cookies: [], origins: [] } });

test("the sitemap contains public, self-canonical pages with unique titles", async ({ page, request }) => {
  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.status()).toBe(200);
  const xml = new XMLParser().parse(await sitemap.text());
  const urls = xml.urlset.url.map(row => row.loc);
  const titles = new Set();
  const allowed = ["/", ...lessons, "/about/", "/privacy-policy/", "/copyright/", "/contact/"];
  const dictionary = JSON.parse(readFileSync("data/source/kanji.json", "utf8"))
    .filter(row => row.문부성 > 0).map(row => "/dictionary/" + row.한자 + "/");
  expect(dictionary).toHaveLength(2136);
  const expected = [...allowed, ...dictionary].map(path => site + encodeURI(path));
  expect(urls.slice().sort()).toEqual(expected.sort());
  const failures = [];
  for (const path of dictionary) {
    const html = readFileSync("dist" + path + "index.html", "utf8");
    const title = html.match(/<title>(.+?)<\/title>/)?.[1];
    if (!title || titles.has(title) || !html.includes('rel="canonical" href="' + site + path + '"') ||
        !html.includes('name="robots" content="index,') || html.includes("noindex") ||
        !html.includes('data-entry-kanji="' + path.split("/")[2] + '"') ||
        !html.includes("data-entry-stroke") || !html.includes('id="offer"') ||
        !html.includes('class="entry-book-number"') || !html.includes('class="sample-label">무료 체험') ||
        !html.includes('class="entry-explanation"') || !html.includes('class="entry-readings"') ||
        (html.match(/class="example-word"/g) ?? []).length > 2 ||
        /data-access-gate|data-sample-map|data-tcg=|href="\/(kanji|sample|reading|learn)\//.test(html)) {
      failures.push(path);
    }
    titles.add(title);
  }
  expect(failures).toEqual([]);
  expect(new Set(urls).size).toBe(urls.length);
  await page.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
  for (const url of allowed.map(path => site + path)) {
    const { pathname } = new URL(url);
    expect(url).toBe(site + pathname);
    expect(pathname).not.toMatch(gatedPath);
    expect(pathname).not.toMatch(/^\/sample\//);
    const response = await page.goto(pathname);
    expect(response.status(), url).toBe(200);
    expect(response.headers()["x-robots-tag"] ?? "", url).not.toMatch(/noindex|none/i);
    expect(response.request().redirectedFrom(), url).toBeNull();
    await expect(page.locator("script[data-access-gate]")).toHaveCount(0);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", url);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /^index,/);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /\S+/);
    expect(new URL(page.url()).pathname).toBe(pathname);
    const title = await page.title();
    expect(titles.has(title), title).toBe(false);
    titles.add(title);
  }
});

test("free articles are readable and connected even without JavaScript", async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false, viewport: { width: 320, height: 740 } });
  try {
    await page.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
    await page.goto("/");
    await expect(page.locator('.study-links, a[href^="/tips/"]')).toHaveCount(0);
    await expect(page.locator("#guide-examples + #guide-book-preview")).toHaveCount(1);
    for (const path of lessons) {
      await page.goto(path);
      const heading = page.locator("article h1");
      await expect(heading).toBeVisible();
      expect(await heading.evaluate(h => h.offsetHeight / parseFloat(getComputedStyle(h).lineHeight))).toBeLessThan(4);
      await expect(page.locator("article details")).toHaveCount(3);
      await page.locator("summary").first().click();
      await expect(page.locator("details[open] p")).toBeVisible();
      await expect(page.locator("main a[href='/#free-sample']")).toHaveCount(1);
      await expect(page.locator('main a[href^="/kanji/"],main a[href^="/sample/"]')).toHaveCount(0);
      await expect(page.locator("main .study-links a")).toHaveCount(2);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      expect(await page.locator("article").innerText()).not.toContain("{{");
    }
  } finally {
    await page.close();
  }
});

test("every built HTML page outside the sitemap explicitly excludes indexing", () => {
  const sitemap = new XMLParser().parse(readFileSync("dist/sitemap.xml", "utf8"));
  const listed = new Set(sitemap.urlset.url.map(row => decodeURI(new URL(row.loc).pathname)));
  const failures = [];
  for (const file of readdirSync("dist", { recursive: true })) {
    if (!file.endsWith(".html")) continue;
    const path = "/" + file.replace(/\\/g, "/").replace(/(^|\/)index\.html$/, "$1");
    if (listed.has(path)) continue;
    const html = readFileSync("dist/" + file, "utf8");
    const directives = html.match(/<meta name="robots"[^>]*>/gi) ?? [];
    if (directives.length !== 1 || !/\bnoindex\b/i.test(directives[0])) failures.push(path);
    if (gatedPath.test(path) && !html.includes("data-access-gate")) failures.push("missing gate " + path);
  }
  expect(failures).toEqual([]);
});

test("search preview offers the package without navigating between entries", async ({ page }) => {
  await page.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
  await page.goto("/dictionary/愛/");
  const offer = page.locator("#offer");
  await expect(page.locator(".entry-words li")).toHaveCount(2);
  await expect(page.locator(".entry-stroke")).toHaveJSProperty("complete", true);
  await page.locator('.entry-words [data-study-kanji="情"]').hover();
  await expect(page.locator(".popover-meaning")).toHaveText("뜻 정");
  await page.locator(".popover-go").click();
  await expect(offer).toBeVisible();
  await expect(offer.locator("a")).toHaveAttribute("href", "https://kanjimanabo.com/");
  await offer.locator("button").click();
  for (const button of await page.locator("[data-offer]").all()) {
    await button.click();
    await expect(offer).toBeVisible();
    await page.keyboard.press("Escape");
  }
  expect(decodeURI(new URL(page.url()).pathname)).toBe("/dictionary/愛/");
  await page.goto("/sample/大/");
  await expect(page.locator("#offer, .popover-go")).toHaveCount(0);
  await expect(page.locator("[data-sample-map]")).toBeVisible();
});
