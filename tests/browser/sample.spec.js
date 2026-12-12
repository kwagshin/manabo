import { test, expect } from "@playwright/test";

const samples = "大天飲火会今女安一上足下";

test.use({ storageState: { cookies: [], origins: [] } });
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("manabo-analytics-consent-v1", JSON.stringify({ choice: "denied", at: Date.now() })));
  await page.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
});

test("the sample covers just the twelve PDF entries, without admitting the visitor", async ({ page }) => {
  for (const ch of samples) {
    const path = "/sample/" + ch + "/";
    const response = await page.goto(path);
    expect(response.status()).toBe(200);
    await expect(page.locator(".entry-header strong")).toHaveText(ch);
    await expect(page.locator(".entry-book-number")).toHaveText("교재 번호 " + (21 + samples.indexOf(ch)));
    await expect(page.locator(".entry-explanation")).not.toBeEmpty();
    await expect(page.locator(".entry-readings")).toBeVisible();
    await expect(page.locator(".entry-words").first()).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(page.locator("a[href]:not([data-entry-zoom], [href^='/privacy-policy/']), [data-access-gate], .popover-go")).toHaveCount(0);
  }
  for (const path of ["/sample/木/", "/sample/木/stars/", "/sample/?kanji=木"]) {
    expect((await page.request.get(encodeURI(path))).status(), path).toBe(404);
  }
  await page.goto("/kanji/一/");
  await expect(page).toHaveURL(/\/\?next=/);
});

test("sample hover and keyboard lookups, art and Starpath stay on one character", async ({ page, context }) => {
  const requests = [];
  page.on("request", req => requests.push(new URL(req.url()).pathname));
  await page.goto("/sample/天/?q=月#from=木");
  const url = page.url();
  await expect(page.locator(".entry-header strong")).toHaveText("天");
  const art = page.getByRole("switch");
  await art.click();
  await expect(art).toHaveAttribute("aria-checked", "true");
  await page.locator(".entry-zoom").click();
  await expect(page.locator(".entry-zoom-dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  const word = page.locator('.entry-words [data-study-kanji="気"]').first();
  await word.hover();
  await expect(page.locator(".study-lookup[open] .popover-meaning")).not.toBeEmpty();
  await expect(page.locator(".study-lookup .popover-note")).not.toBeEmpty();
  await word.click();
  await word.click({modifiers:["Meta"]});
  await word.press("Enter");
  await expect(page.locator(".study-lookup a")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.locator("[data-sample-map]").click();
  const map = page.frameLocator(".entry-map-dialog iframe");
  const center = map.locator("#map .cur");
  const next = map.locator('#map [data-k="大"]');
  await expect(center).toHaveAttribute("data-k", "天");
  await next.hover();
  await expect(map.locator(".study-lookup[open] .popover-meaning")).toHaveText("큰 대");
  await next.click();
  await expect(center).toHaveAttribute("data-k", "天");
  await expect(map.locator("a[href], .star-search")).toHaveCount(0);
  await center.click();
  await expect(map.locator("#reveal")).toBeVisible();
  await expect(map.locator("#detail-link")).toBeHidden();
  await page.getByRole("button", {name:"별길 닫기"}).click();
  await expect(page).toHaveURL(url);
  expect(context.pages()).toHaveLength(1);
  expect(requests.filter(path => /^\/(kanji|learn|data)\//.test(path))).toEqual([]);
});

test("touch users can preview a word and close it without following a link", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, hasTouch: true, viewport: {width: 360, height: 780} });
  try {
    const page = await context.newPage();
    await page.goto("/sample/一/");
    await page.getByRole("button", {name:"거부", exact:true}).click();
    const word = page.locator(".entry-words [data-study-kanji]").first();
    await word.tap();
    await expect(page.locator(".study-lookup[open] .popover-meaning")).not.toBeEmpty();
    await page.getByRole("button", {name:"간단 정보 닫기"}).tap();
    await expect(page.locator(".study-lookup")).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(page.locator(".entry-header strong")).toHaveText("一");
  } finally {
    await context.close();
  }
});
