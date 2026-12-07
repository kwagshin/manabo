import { test, expect } from "@playwright/test";

const mockCode = "manabo26";
const fromPdf = next => "/previews/intro/?next=" + encodeURIComponent(next);

async function prepare(page, { consent = true } = {}) {
  if (consent) await page.addInitScript(() => localStorage.setItem("manabo-analytics-consent-v1", JSON.stringify({ choice: "denied", at: Date.now() })));
  await page.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
}

const codeInput = page => page.getByRole("textbox", { name: "접속코드" });
const enter = page => page.getByRole("button", { name: "입장하기" });
const status = page => page.locator("[data-code-status]");

for (const width of [320, 390, 1280]) test(`the buyer intro preview stays local, ad-free and in the decided order at ${width}px`, async ({ page }, testInfo) => {
  await prepare(page);
  await page.setViewportSize({ width, height: 900 });
  const external = [];
  page.on("request", request => { if (new URL(request.url()).hostname !== "127.0.0.1") external.push(request.url()); });
  await page.goto("/previews/intro/");

  await expect(page.getByText("마나보 PDF 책 연동 웹사이트", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("아낌없이 쓰고,그림으로 기억하는 한자 2,324자");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
  await expect(page.locator('meta[name="google-adsense-account"], script[src*="googlesyndication"], ins.adsbygoogle')).toHaveCount(0);

  // Decided cards: entry + purchase → title + intro video → book-and-web guide with its own video.
  const cards = page.locator("main > section");
  await expect(cards).toHaveCount(3);
  await expect(cards.nth(0)).toHaveAccessibleName("구매자 입장과 책 구매");
  await expect(cards.nth(0).getByRole("textbox", { name: "구매자 접속코드" })).toBeVisible();
  await expect(cards.nth(0).getByRole("button", { name: "입장하기" })).toBeVisible();
  await expect(cards.nth(0).getByRole("button", { name: "구매하기 (준비 중)" })).toBeVisible();
  await expect(cards.nth(1).getByRole("heading", { level: 1 })).toBeVisible();
  await expect(cards.nth(1).locator('[data-video-slot="intro"]')).toBeVisible();
  await expect(cards.nth(2).getByRole("heading", { level: 2, name: "책과 웹, 이렇게 써요" })).toBeVisible();
  await expect(cards.nth(2).locator('[data-video-slot="howto"]')).toBeVisible();
  const order = [codeInput(page), enter(page), page.getByRole("button", { name: "구매하기 (준비 중)" }),
    page.getByRole("heading", { level: 1 }), page.locator('[data-video-slot="intro"]'),
    page.getByRole("heading", { level: 2, name: "책과 웹, 이렇게 써요" }), page.locator(".intro-steps"), page.locator('[data-video-slot="howto"]')];
  const tops = [];
  for (const locator of order) tops.push((await locator.boundingBox()).y);
  expect(tops).toEqual([...tops].sort((a, b) => a - b));
  // Entry is the primary action; purchase is the outlined secondary one.
  expect(await enter(page).evaluate(el => getComputedStyle(el).backgroundColor)).toBe("rgb(188, 0, 45)");
  expect(await page.getByRole("button", { name: "구매하기 (준비 중)" }).evaluate(el => getComputedStyle(el).backgroundColor)).not.toBe("rgb(188, 0, 45)");
  await expect(page.getByRole("heading", { name: "이용 안내와 문의" })).toHaveCount(0);
  await expect(page.locator(".intro-links")).toHaveCount(0);

  // Steps 1–3 sit in one column, joined by a vertical line from each number to the next.
  const steps = page.locator(".intro-steps > li");
  await expect(steps).toHaveCount(3);
  await expect(steps).toHaveText([/^PDF에서 한자를 고릅니다/, /^웹에서 한자 상세를 봅니다/, /^문제를 풀고 별길을 따라갑니다/]);
  const geometry = await steps.evaluateAll(items => items.map(item => {
    const box = item.getBoundingClientRect();
    const line = getComputedStyle(item, "::after");
    return { left: box.left, top: box.top, bottom: box.bottom, line: line.content !== "none" ? { width: parseFloat(line.width), height: parseFloat(line.height), left: parseFloat(line.left) } : null };
  }));
  expect(new Set(geometry.map(step => Math.round(step.left))).size).toBe(1);
  for (const [index, step] of geometry.entries()) {
    if (index === 2) { expect(step.line).toBeNull(); continue; }
    expect(step.line.width).toBeGreaterThan(0);
    // The line runs from below this number (32px circle) to where the next number starts.
    expect(step.line.height).toBeCloseTo(geometry[index + 1].top - step.top - 32, 0);
    expect(step.line.left + step.line.width / 2).toBeCloseTo(16, 0);
  }

  // Undecided video and purchase stay inert placeholders, not invented links.
  await expect(page.locator("[data-video-slot] iframe, [data-video-slot] a")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "구매하기 (준비 중)" })).toBeDisabled();
  await expect(page.getByRole("textbox", { name: /이메일|아이디/ })).toHaveCount(0);
  const hrefs = await page.locator("main a[href]").evaluateAll(links => links.map(link => link.getAttribute("href")));
  expect(hrefs.every(href => href.startsWith("/"))).toBe(true);

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath(`intro-preview-${width}.png`), fullPage: true });
  expect(external).toEqual([]);
});

async function expectEntryInFirstScreen(page, visibleBottom, { purchase = true } = {}) {
  const targets = [codeInput(page), enter(page)];
  if (purchase) targets.push(page.getByRole("button", { name: "구매하기 (준비 중)" }));
  for (const target of targets) {
    const box = await target.boundingBox();
    expect(box.y + box.height).toBeLessThanOrEqual(visibleBottom);
  }
  expect(await page.evaluate(() => scrollY)).toBe(0);
}

// The existing analytics banner is kept as is. On a first visit the code entry always sits above it;
// the secondary purchase button does too except on a 320x568 screen, where it shows once the banner closes.
for (const [width, height, purchaseAboveBanner] of [[320, 568, false], [360, 740, true], [375, 667, true], [390, 844, true], [412, 915, true]]) test(`a first-time phone visitor reaches the code entry without scrolling at ${width}x${height}`, async ({ page }, testInfo) => {
  await prepare(page, { consent: false });
  await page.setViewportSize({ width, height });
  await page.goto(fromPdf("/kanji/木/"));
  const banner = page.getByRole("region", { name: "방문 분석 선택" });
  await expect(banner).toBeVisible();
  await expectEntryInFirstScreen(page, (await banner.boundingBox()).y, { purchase: purchaseAboveBanner });
  await page.screenshot({ path: testInfo.outputPath(`intro-first-screen-${width}x${height}.png`) });
  await banner.getByRole("button", { name: "거부" }).click();
  await expect(banner).toBeHidden();
  await expectEntryInFirstScreen(page, height);
});

test("a PDF link visitor sees empty and wrong-code guidance, retries, and lands on the original kanji", async ({ page }, testInfo) => {
  await prepare(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(fromPdf("/kanji/木/"));

  await enter(page).click();
  await expect(status(page)).toHaveText("접속코드를 입력해 주세요.");
  await expect(codeInput(page)).toHaveAttribute("aria-invalid", "true");
  await expect(codeInput(page)).toBeFocused();
  await page.screenshot({ path: testInfo.outputPath("intro-code-empty.png") });

  await codeInput(page).fill("WRONG-0000");
  await enter(page).click();
  await expect(status(page)).toHaveText("확인하고 있어요…");
  await expect(enter(page)).toBeDisabled();
  await expect(status(page)).toHaveText("맞지 않는 접속코드예요. 다시 확인하고 입력해 주세요.");
  await expect(enter(page)).toBeEnabled();
  await expect(codeInput(page)).toBeFocused();
  await expect(page).toHaveURL(/\/previews\/intro\/\?next=/);
  await page.screenshot({ path: testInfo.outputPath("intro-code-invalid.png") });

  // The retired mock code no longer opens the site.
  await codeInput(page).fill("TEST-2324");
  await enter(page).click();
  await expect(status(page)).toHaveText("맞지 않는 접속코드예요. 다시 확인하고 입력해 주세요.");

  // Typing again clears the error; surrounding spaces and capitals are accepted.
  await codeInput(page).fill(` ${mockCode.toUpperCase()} `);
  await expect(status(page)).toHaveText("");
  await expect(codeInput(page)).toHaveAttribute("aria-invalid", "false");
  await codeInput(page).press("Enter");
  await expect(page).toHaveURL(/\/kanji\/%E6%9C%A8\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("木");
});

test("a registered device opens the PDF kanji directly, keeping filters, and refuses off-site returns", async ({ page }) => {
  await prepare(page);
  await page.goto("/previews/intro/");
  await codeInput(page).fill(mockCode);
  await enter(page).click();
  await expect(page).toHaveURL(/\/kanji\/$/);

  await page.goto(fromPdf("/kanji/林/"));
  await expect(page).toHaveURL(/\/kanji\/%E6%9E%97\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("林");

  await page.goto(fromPdf("/kanji/?jlpt=JLPT N5"));
  await expect(page).toHaveURL(/\/kanji\/\?jlpt=JLPT(%20|\+)N5$/);

  for (const next of ["//example.com/", "https://example.com/", "/\\example.com", "/about/"]) {
    await page.goto(fromPdf(next));
    await expect(page).toHaveURL(/127\.0\.0\.1:\d+\/kanji\/$/);
  }

  // Clearing the mock registration brings the code entry back.
  await page.goto("/previews/intro/");
  await page.getByRole("button", { name: "모의 기기 등록 지우기" }).click();
  await page.goto(fromPdf("/kanji/林/"));
  await expect(codeInput(page)).toBeVisible();
  await expect(page).toHaveURL(/\/previews\/intro\/\?next=/);
});

test("the buyer intro preview follows the saved dark theme", async ({ page }, testInfo) => {
  await prepare(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/previews/intro/");
  await page.locator(".site-header").getByRole("button", { name: "다크모드로 전환" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator(".intro-hero")).toHaveCSS("background-color", "rgb(20, 20, 20)");
  await page.screenshot({ path: testInfo.outputPath("intro-preview-dark-390.png"), fullPage: true });
});
