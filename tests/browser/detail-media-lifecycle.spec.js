import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { mediaSourceId } from "../../src/image-sources.js";

const rows = JSON.parse(await readFile(new URL("../../data/source/kanji.json", import.meta.url)));
const media = JSON.parse(await readFile(new URL("../../data/source/media.json", import.meta.url)));
const car = rows.find(row => row.한자 === "車");
const illustrationId = mediaSourceId(car["이미지 2"]);
const illustration = media.items.image2[illustrationId].detail.url;
const illustrationCard = media.items.image2[illustrationId].card.url;
const animation = media.items.stroke[mediaSourceId(car["움직이는 획순"])].detail.url;
const diagram = media.items.stroke[mediaSourceId(car["획순 이미지"])].detail.url;
const svg = await readFile(new URL("../fixtures/strokes/車.svg", import.meta.url));

for (const reducedMotion of ["reduce", "no-preference"]) {
  test(`failed display images offer recovery and the local numbered stroke diagram under ${reducedMotion}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.addInitScript(() => localStorage.setItem("manabo-analytics-consent-v1", JSON.stringify({ choice: "denied", at: Date.now() })));
    await page.route("**" + illustration, route => route.fulfill({ status: 404, body: "" }));
    await page.route("**" + illustrationCard, route => route.fulfill({ status: 404, body: "" }));
    await page.route("**" + animation + "*", route => route.fulfill({ status: 404, body: "" }));
    await page.route("**" + diagram + "*", route => route.fulfill({ contentType: "image/svg+xml", body: svg }));
    const originals = [];
    page.on("request", req => { if (/drive\.google|googleusercontent/.test(req.url())) originals.push(req.url()); });
    await page.goto("/kanji/車/", { waitUntil: "domcontentloaded" });
    const art = page.locator(".entry-art");
    const stroke = page.locator(".entry-stroke");
    await expect(page.getByRole("button", { name: "다시 시도" })).toBeVisible();
    await expect(page.locator("[data-entry-zoom]")).toBeHidden();
    await expect.poll(() => stroke.evaluate(img => img.complete && img.naturalWidth > 0 && new URL(img.currentSrc).pathname)).toBe(diagram);
    await page.getByRole("button", { name: "애니로 보기" }).click();
    await expect.poll(() => art.evaluate(img => img.naturalWidth > 0 && new URL(img.currentSrc).pathname)).toContain("/media/image1/");
    await expect(page.locator("[data-entry-zoom]")).toHaveAttribute("href", /\/media\/image1\//);
    expect(originals).toEqual([]);
    await expect(page.locator("[data-entry-kanji]")).toContainText(car.풀이);
  });
}

test("the mnemonic, readings and related links remain usable when all media sources fail", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("manabo-analytics-consent-v1", JSON.stringify({ choice: "denied", at: Date.now() })));
  await page.route("**/media/**", route => route.fulfill({ status: 404, body: "" }));
  await page.route(/^https:\/\/(?:drive\.google\.com|lh3\.googleusercontent\.com)\//, route => route.fulfill({ status: 404, body: "" }));
  await page.goto("/kanji/車/", { waitUntil: "domcontentloaded" });
  const entry = page.locator("[data-entry-kanji]");
  await expect(entry.getByRole("heading", { name: "암기 풀이" })).toBeVisible();
  await expect(entry).toContainText(car.풀이);
  await expect(entry.getByRole("heading", { name: "일본어 읽기" })).toBeVisible();
  const link = entry.locator(".entry-words a[data-study-kanji]").first();
  await link.click();
  await expect(page.locator("dialog.study-lookup[open] .popover-glyph")).toHaveText(await link.getAttribute("data-study-kanji"));
});

for (const reducedMotion of ["reduce", "no-preference"]) {
  test(`stroke failure and retry restore the animated diagram with ${reducedMotion}`, async ({page}) => {
    let blocked = true;
    await page.emulateMedia({reducedMotion});
    await page.route("**/media/stroke/**", route => blocked ? route.abort() : route.fulfill({contentType:"image/svg+xml", body:svg}));
    await page.goto("/kanji/車/");
    const error = page.locator("[data-stroke-error]"), img = page.locator("img.entry-stroke");
    await expect(error).toBeVisible();
    await expect(img).toBeHidden();
    blocked = false;
    await error.getByRole("button", {name:"다시 시도"}).click();
    await expect(error).toBeHidden();
    await expect.poll(() => img.evaluate(i => i.complete && i.naturalWidth && new URL(i.currentSrc).pathname)).toBe(animation);
    await expect(img).toBeVisible();
  });
}


test("a delayed detail module cannot swallow or replay the first style selection", async ({ page }) => {
  let release;
  const paused = new Promise(resolve => { release = resolve; });
  await page.route("**/src/character-page.js*", async route => { await paused; await route.continue(); });
  try {
    await page.goto("/kanji/木/", { waitUntil: "commit" });
    const toggle = page.getByRole("switch");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    await expect(page.locator(".entry-art")).toHaveAttribute("srcset", /image1/);
    await expect(page.locator("[data-entry-zoom]")).toHaveAttribute("href", /image1/);
    release();
    await page.waitForLoadState("domcontentloaded");
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    await toggle.press("Space");
    await expect(toggle).toHaveAttribute("aria-checked", "false");
  } finally { release(); }
});

test("retries the same style after both display sizes failed, then re-enables zoom", async ({page}) => {
  let down = true;
  await page.route("**/media/image2/**", route => down ? route.fulfill({status:404,body:""}) : route.continue());
  await page.goto("/kanji/木/");
  await expect(page.getByRole("button", {name:"다시 시도"})).toBeVisible();
  await expect(page.locator("[data-entry-zoom]")).not.toHaveAttribute("href", /./);
  await expect(page.locator(".entry-zoom-dialog")).toHaveCount(0);
  down = false;
  await page.getByRole("button", {name:"다시 시도"}).click();
  await expect.poll(() => page.locator(".entry-art").evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
  await expect(page.locator("[data-art-error]")).toBeHidden();
  await page.locator("[data-entry-zoom]").click();
  await expect.poll(() => page.locator(".entry-zoom-dialog img").evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
});
