import { test, expect } from "@playwright/test";

async function prepare(page) {
  await page.addInitScript(() => {
    const key = "manabo-analytics-consent-v1";
    if (window === window.top && !localStorage.getItem(key)) {
      localStorage.setItem(key, JSON.stringify({ choice: "denied", at: Date.now() }));
    }
  });
  await page.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
}

for (const width of [320, 390, 1280]) test(`the header theme switch persists across learning pages at ${width}px`, async ({ page }, testInfo) => {
  await prepare(page);
  await page.setViewportSize({ width, height: 900 });
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  const button = page.locator(".site-header").getByRole("button", { name: "라이트모드로 전환" });
  await expect(button).toBeVisible();
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  const darkToggle = page.locator(".site-header").getByRole("button", { name: "다크모드로 전환" });
  await expect(darkToggle).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(button).toBeFocused();
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(0, 0, 0)");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath(`theme-home-dark-${width}.png`) });
  for (const path of ["/kanji/", "/kanji/林/", "/reading/", "/learn/", "/learn/choice/", "/learn/game/", "/book/", "/about/", "/copyright/"]) {
    await page.goto(path);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.locator("body")).toHaveCSS("color", "rgb(245, 245, 245)");
    await expect(page.locator(".site-header").getByRole("button", { name: "라이트모드로 전환" })).toBeVisible();
    if (path === "/kanji/") {
      await expect(page.locator("[data-directory-grid] a").first()).toBeVisible();
      await expect(page.locator(".info-page")).toHaveCSS("background-color", "rgb(20, 20, 20)");
      await page.screenshot({ path: testInfo.outputPath(`theme-kanji-dark-${width}.png`) });
    }
  }
  await page.locator(".site-header").getByRole("button", { name: "라이트모드로 전환" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(241, 241, 241)");
});

test("saved light theme applies before the header module loads", async ({ page }) => {
  await prepare(page);
  await page.addInitScript(() => localStorage.setItem("manabo-theme-v1", "light"));
  await page.route("**/src/site-info.js", route => route.abort());
  await page.goto("/contact/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(241, 241, 241)");
});

test("the first theme click works while site scripts are still loading", async ({ page }) => {
  await prepare(page);
  let release;
  const paused = new Promise(resolve => { release = resolve; });
  await page.route("**/src/theme.js*", async route => { await paused; await route.continue(); });
  try {
    await page.goto("/kanji/間/", { waitUntil: "commit" });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.locator(".site-header [data-theme-toggle]").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  } finally { release(); }
  await page.waitForLoadState("domcontentloaded");
  await page.getByRole("button", { name: "다크모드로 전환" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("blocked storage still permits theme switching", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", { get() { throw new DOMException("blocked", "SecurityError"); } });
  });
  await page.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.locator(".site-header").getByRole("button", { name: "라이트모드로 전환" }).click();
  await expect(page.locator(".site-header").getByRole("button", { name: "다크모드로 전환" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("another open tab follows the saved theme without reloading", async ({ page, context }) => {
  await prepare(page);
  const other = await context.newPage();
  await prepare(other);
  await page.goto("/");
  const firstDocument = await page.evaluate(() => performance.timeOrigin);
  let release;
  const paused = new Promise(resolve => { release = resolve; });
  await other.route("**/src/theme.js*", async route => { await paused; await route.continue(); });
  try {
    await other.goto("/privacy-policy/", { waitUntil: "commit" });
    await expect(other.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.locator(".site-header").getByRole("button", { name: "라이트모드로 전환" }).click();
    await expect(other.locator("html")).toHaveAttribute("data-theme", "light");
  } finally { release(); }
  await other.waitForLoadState("load");
  const secondDocument = await other.evaluate(() => performance.timeOrigin);
  await other.locator(".site-header").getByRole("button", { name: "다크모드로 전환" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(firstDocument);
  expect(await other.evaluate(() => performance.timeOrigin)).toBe(secondDocument);
});

test("the Starpath shortcut and the header use the same saved theme", async ({ page }) => {
  await prepare(page);
  await page.addInitScript(() => {
    if (!localStorage.getItem("manabo-theme-v1")) localStorage.setItem("manabo-theme-v1", "light");
  });
  await page.goto("/learn/game/");
  const shortcut = page.locator(".star-night-guide").getByRole("button", { name: "다크모드로 전환" });
  await shortcut.click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await page.locator(".site-header").getByRole("button", { name: "라이트모드로 전환" }).click();
  await expect(shortcut).toBeVisible();
});

test("quiz screenshots follow the selected site theme", async ({ page }) => {
  await prepare(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/learn/");
  for (const [index, suffix] of ["-dark.webp", ".webp", "-dark.webp"].entries()) {
    if (index > 0) {
      await page.locator(".site-header [data-theme-toggle]").click();
    }
    for (const [mode, label] of [["choice", "사지선다"], ["words", "단어"], ["reading", "독해"], ["review", "회독"], ["starpath", "한자 별길"], ["cinema", "한자 극장"]]) {
      const image = page.locator(".quiz-shelf").getByRole("link", { name: label, exact: true }).locator("picture img");
      await expect(image).toBeVisible();
      await expect.poll(() => image.evaluate(img =>
        img.complete && img.naturalWidth ? new URL(img.currentSrc).pathname : ""
      )).toBe(`/images/quiz-preview-${mode}${suffix}`);
    }
  }
});
