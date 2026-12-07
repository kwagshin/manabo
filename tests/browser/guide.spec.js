import { test, expect } from "@playwright/test";

const accessCode = "manabo26";
const learningPaths = ["/kanji/", "/kanji/%E6%9C%A8/", "/kanji/compare/trees/", "/learn/", "/learn/choice/", "/learn/words/", "/learn/game/", "/reading/", "/reading/story-1/"];
const openPaths = ["/guide/", "/about/", "/privacy-policy/", "/copyright/", "/contact/"];

async function prepare(page, { consent = true } = {}) {
  if (consent) await page.addInitScript(() => localStorage.setItem("manabo-analytics-consent-v1", JSON.stringify({ choice: "denied", at: Date.now() })));
  await page.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
}

const codeInput = page => page.getByRole("textbox", { name: "구매자 접속코드" });
const enter = page => page.getByRole("button", { name: "입장하기" });
const status = page => page.locator("[data-code-status]");
const purchase = page => page.getByRole("button", { name: "PDF 책 구매하기 (준비 중)" });

test.describe("a device that has not entered the code", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  for (const width of [320, 390, 1280]) test(`the guide puts code entry and purchase first, then the book, then three steps at ${width}px`, async ({ page }, testInfo) => {
    await prepare(page);
    await page.setViewportSize({ width, height: 900 });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto("/guide/");

    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://kanjimanabo.com/guide/");
    await expect(page.locator('meta[name="google-adsense-account"], script[src*="googlesyndication"], ins.adsbygoogle')).toHaveCount(0);
    const cards = page.locator("main > section");
    await expect(cards).toHaveCount(3);
    await expect(cards.nth(0)).toHaveAccessibleName("구매자 입장과 책 구매");
    await expect(cards.nth(1).getByRole("heading", { level: 1 })).toHaveText("아낌없이 쓰고,그림으로 기억하는 한자 2,324자");
    await expect(cards.nth(2).getByRole("heading", { level: 2, name: "책과 웹, 이렇게 써요" })).toBeVisible();
    const order = [codeInput(page), enter(page), purchase(page), page.getByRole("heading", { level: 1 }), page.locator(".guide-steps")];
    const tops = [];
    for (const locator of order) tops.push((await locator.boundingBox()).y);
    expect(tops).toEqual([...tops].sort((a, b) => a - b));

    // Entry is the primary action. Store, price and videos are undecided, so none of them appear.
    expect(await enter(page).evaluate(el => getComputedStyle(el).backgroundColor)).toBe("rgb(188, 0, 45)");
    await expect(purchase(page)).toBeDisabled();
    await expect(cards.nth(0).locator("a")).toHaveCount(0);
    await expect(page.locator("main")).not.toContainText(/\d\s*원|₩|\$/);
    await expect(page.locator("main iframe, main video")).toHaveCount(0);
    await expect(page.getByRole("textbox", { name: /이메일|아이디/ })).toHaveCount(0);

    const steps = page.locator(".guide-steps > li");
    await expect(steps).toHaveText([/^PDF에서 한자를 고릅니다/, /^웹에서 한자 상세를 봅니다/, /^문제를 풀고 별길을 따라갑니다/]);
    const geometry = await steps.evaluateAll(items => items.map(item => {
      const line = getComputedStyle(item, "::after");
      return { left: item.getBoundingClientRect().left, top: item.getBoundingClientRect().top, line: line.content === "none" ? null : parseFloat(line.height) };
    }));
    expect(new Set(geometry.map(step => Math.round(step.left))).size).toBe(1);
    expect(geometry[0].line).toBeCloseTo(geometry[1].top - geometry[0].top - 32, 0);
    expect(geometry[1].line).toBeCloseTo(geometry[2].top - geometry[1].top - 32, 0);
    expect(geometry[2].line).toBeNull();

    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`guide-${width}.png`), fullPage: true });
    expect(errors).toEqual([]);
  });

  test("the root sends a first visit to the guide and a returning visit straight to the catalog", async ({ page }) => {
    await prepare(page);
    const destinations = [];
    page.on("request", request => {
      if (request.isNavigationRequest()) destinations.push(new URL(request.url()).pathname);
    });

    await page.goto("/", { waitUntil: "commit" });
    await expect(page).toHaveURL(/\/guide\/$/);
    await expect(codeInput(page)).toBeVisible();
    expect(destinations).toEqual(["/", "/guide/"]);

    await codeInput(page).fill(accessCode);
    await enter(page).click();
    await expect(page).toHaveURL(/\/kanji\/$/);
    await expect(page.getByRole("heading", { name: "한자 도감", exact: true })).toBeVisible();

    destinations.length = 0;
    await page.goto("/", { waitUntil: "commit" });
    await expect(page).toHaveURL(/\/kanji\/$/);
    await expect(page.getByRole("heading", { name: "한자 도감", exact: true })).toBeVisible();
    expect(destinations).toEqual(["/", "/kanji/"]);
  });

  test("a historical home bookmark still returns to the original kanji after entry", async ({ page }) => {
    await prepare(page);
    const fragment = "#kanji=%E6%9C%A8";
    await page.goto("/" + fragment, { waitUntil: "commit" });
    await expect(codeInput(page)).toBeVisible();
    expect(new URL(page.url()).searchParams.get("next")).toBe("/kanji/" + fragment);

    await codeInput(page).fill(accessCode);
    await enter(page).click();
    await expect(page).toHaveURL(/\/kanji\/%E6%9C%A8\/$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("木");
  });

  test("every learning page sends the visitor to the guide; the guide and policy pages stay open", async ({ page }) => {
    await prepare(page);
    for (const path of learningPaths) {
      await page.goto(path);
      await expect(page, path).toHaveURL(new RegExp("/guide/\\?next=" + encodeURIComponent(path).replace(/[%.*+?^${}()|[\]\\]/g, "\\$&") + "$"));
      await expect(codeInput(page)).toBeVisible();
    }
    for (const path of openPaths) {
      await page.goto(path);
      await expect(page, path).toHaveURL(new RegExp(path.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&") + "$"));
    }
  });

  test("a PDF link visitor sees empty and wrong-code guidance, retries, and lands on the original kanji", async ({ page }, testInfo) => {
    await prepare(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/kanji/%E6%9C%A8/");
    await expect(page).toHaveURL(/\/guide\/\?next=%2Fkanji%2F%25E6%259C%25A8%2F$/);

    await enter(page).click();
    await expect(status(page)).toHaveText("접속코드를 입력해 주세요.");
    await expect(codeInput(page)).toHaveAttribute("aria-invalid", "true");
    await expect(codeInput(page)).toBeFocused();
    await page.screenshot({ path: testInfo.outputPath("guide-code-empty.png") });

    await codeInput(page).fill("wrong-code");
    await enter(page).click();
    await expect(status(page)).toHaveText("맞지 않는 접속코드예요. 책에 적힌 코드를 다시 확인해 주세요.");
    await expect(codeInput(page)).toBeFocused();
    await expect(page).toHaveURL(/\/guide\/\?next=/);
    await page.screenshot({ path: testInfo.outputPath("guide-code-invalid.png") });

    await codeInput(page).fill(` ${accessCode.toUpperCase()} `);
    await expect(status(page)).toHaveText("");
    await codeInput(page).press("Enter");
    await expect(page).toHaveURL(/\/kanji\/%E6%9C%A8\/$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("木");
  });

  test("a device that entered the code opens PDF links directly, keeps filters and Starpath, and refuses off-site returns", async ({ page }) => {
    await prepare(page);
    await page.goto("/guide/");
    await codeInput(page).fill(accessCode);
    await enter(page).click();
    await expect(page).toHaveURL(/\/kanji\/$/);
    await expect(page.getByRole("heading", { name: "한자 도감", exact: true })).toBeVisible();

    await page.goto("/kanji/%E6%9E%97/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("林");
    await page.goto("/kanji/?jlpt=JLPT%20N5");
    await expect(page).toHaveURL(/\/kanji\/\?jlpt=JLPT%20N5$/);
    await page.goto("/learn/game/");
    await expect(page.locator("#map .cur")).toHaveAttribute("data-k", "門");
    await page.goto("/guide/?next=" + encodeURIComponent("/kanji/林/"));
    await expect(page).toHaveURL(/\/kanji\/%E6%9E%97\/$/);

    for (const next of ["//example.com/", "https://example.com/", "/\\example.com", "/about/"]) {
      await page.goto("/guide/?next=" + encodeURIComponent(next));
      await expect(page).toHaveURL(/127\.0\.0\.1:\d+\/kanji\/$/);
    }
  });

  test("a browser that blocks storage is let into learning pages instead of being locked out", async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(window, "localStorage", { get() { throw new DOMException("blocked", "SecurityError"); } }));
    await prepare(page, { consent: false });
    await page.goto("/kanji/%E6%9C%A8/");
    await expect(page).toHaveURL(/\/kanji\/%E6%9C%A8\/$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("木");
  });

  // Fills this origin's localStorage to its real quota: reads still work, every write throws QuotaExceededError.
  const fillStorage = page => page.evaluate(() => {
    let low = 0, high = 16 * 1024 * 1024;
    while (low + 1 < high) {
      const size = Math.floor((low + high) / 2);
      try { localStorage.setItem("fill", "x".repeat(size)); low = size; } catch { high = size; }
    }
    try { localStorage.setItem("probe", "1"); return "writable"; } catch (error) { return error.name; }
  });

  test("a browser whose localStorage is full keeps the code in a cookie and reaches the original kanji", async ({ page }) => {
    await prepare(page);
    await page.goto("/kanji/%E6%9C%A8/?from=pdf#reading");
    expect(await fillStorage(page)).toBe("QuotaExceededError");
    await codeInput(page).fill(accessCode);
    await enter(page).click();
    await expect(page).toHaveURL(/\/kanji\/%E6%9C%A8\/\?from=pdf#reading$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("木");
    await page.goto("/", { waitUntil: "commit" });
    await expect(page).toHaveURL(/\/kanji\/$/);
    await page.goto("/learn/game/");
    await expect(page.locator("#map .cur")).toHaveAttribute("data-k", "門");
  });

  test("a browser that can keep the code nowhere is told so and stays on the guide", async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(Document.prototype, "cookie", { get: () => "", set: () => {}, configurable: true }));
    await prepare(page);
    await page.goto("/kanji/%E6%9C%A8/");
    expect(await fillStorage(page)).toBe("QuotaExceededError");
    await codeInput(page).fill(accessCode);
    await enter(page).click();
    await expect(status(page)).toHaveText("코드는 맞지만 이 브라우저에 입장 기록을 저장하지 못했어요. 브라우저 저장 공간을 비우거나 쿠키 차단을 풀고 다시 입장해 주세요.");
    await expect(page).toHaveURL(/\/guide\/\?next=%2Fkanji%2F%25E6%259C%25A8%2F$/);
    await expect(codeInput(page)).toHaveValue(accessCode);
    await expect(enter(page)).toBeEnabled();
  });

  // The existing analytics banner is kept as is. The code entry sits above it on a first visit;
  // the secondary purchase button does too except on a 320x568 screen, where it shows once the banner closes.
  for (const [width, height, purchaseAboveBanner] of [[320, 568, false], [360, 740, true], [375, 667, true], [390, 844, true], [412, 915, true]]) test(`a first-time phone visitor from a PDF link reaches the code entry without scrolling at ${width}x${height}`, async ({ page }, testInfo) => {
    await prepare(page, { consent: false });
    await page.setViewportSize({ width, height });
    await page.goto("/kanji/%E6%9C%A8/");
    const banner = page.getByRole("region", { name: "방문 분석 선택" });
    await expect(banner).toBeVisible();
    const targets = [codeInput(page), enter(page)];
    if (purchaseAboveBanner) targets.push(purchase(page));
    const bannerTop = (await banner.boundingBox()).y;
    for (const target of targets) {
      const box = await target.boundingBox();
      expect(box.y + box.height).toBeLessThanOrEqual(bannerTop);
    }
    expect(await page.evaluate(() => scrollY)).toBe(0);
    await page.screenshot({ path: testInfo.outputPath(`guide-first-screen-${width}x${height}.png`) });
    await banner.getByRole("button", { name: "거부" }).click();
    const box = await purchase(page).boundingBox();
    expect(box.y + box.height).toBeLessThanOrEqual(height);
  });
});

test("every footer links to the guide", async ({ page }) => {
  await prepare(page);
  for (const path of [...openPaths, "/kanji/", "/kanji/木/", "/learn/", "/learn/game/", "/reading/"]) {
    await page.goto(path);
    await expect(page.locator("footer").getByRole("link", { name: "이용 가이드" }).first(), path).toHaveAttribute("href", "/guide/");
  }
});
