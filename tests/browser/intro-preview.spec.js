import { test, expect } from "@playwright/test";

async function prepare(page) {
  await page.addInitScript(() => localStorage.setItem("manabo-analytics-consent-v1", JSON.stringify({ choice: "denied", at: Date.now() })));
  await page.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
}

for (const width of [320, 390, 1280]) test(`the buyer intro preview stays local, ad-free and fits ${width}px`, async ({ page }, testInfo) => {
  await prepare(page);
  await page.setViewportSize({ width, height: 900 });
  const external = [];
  page.on("request", request => { if (new URL(request.url()).hostname !== "127.0.0.1") external.push(request.url()); });
  await page.goto("/previews/intro/");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("아낌없이 쓰고,그림으로 기억하는 한자 2,324자");
  await expect(page.getByRole("note")).toContainText("비공개 로컬 미리보기");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
  await expect(page.locator('meta[name="google-adsense-account"], script[src*="googlesyndication"], ins.adsbygoogle')).toHaveCount(0);
  for (const name of ["책과 웹, 이렇게 나눠 씁니다", "사용법", "소개 영상", "구매와 입장", "이용 안내와 문의"]) {
    await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
  }

  // Undecided video, purchase and entry stay inert placeholders, not invented links.
  await expect(page.locator("[data-video-slot] iframe, [data-video-slot] a")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "구매하기 (준비 중)" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "구매자 입장 (준비 중)" })).toBeDisabled();
  const hrefs = await page.locator("main a[href]").evaluateAll(links => links.map(link => link.getAttribute("href")));
  expect(hrefs.every(href => href.startsWith("/") || href.startsWith("#"))).toBe(true);

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath(`intro-preview-${width}.png`), fullPage: true });
  await page.getByRole("link", { name: "구매자 입장" }).click();
  await expect(page).toHaveURL(/#purchase$/);
  expect(external).toEqual([]);
});

test("the buyer intro preview follows the saved dark theme", async ({ page }, testInfo) => {
  await prepare(page);
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto("/previews/intro/");
  await page.locator(".site-header").getByRole("button", { name: "다크모드로 전환" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator(".intro-hero")).toHaveCSS("background-color", "rgb(20, 20, 20)");
  await page.screenshot({ path: testInfo.outputPath("intro-preview-dark-390.png"), fullPage: true });
});
