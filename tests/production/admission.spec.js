import { test, expect } from "@playwright/test";
import { testAccessCode } from "../admission-fixture.js";

test.use({ storageState: { cookies: [], origins: [] } });
test.beforeEach(async ({ page }) => {
  await page.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1"
    ? route.continue() : route.abort());
});

test("the production build rejects the development fixture", async ({ page }) => {
  await page.goto("/");
  await page.locator("#access-code").fill(testAccessCode);
  await page.getByRole("button", { name: "입장하기" }).click();
  await expect(page.locator("[data-code-status]")).toContainText("맞지 않는 접속 코드");
});

for (const path of ["/kanji/", "/learn/game/", "/reading/"]) {
  test("blocked storage preserves the admission prompt for " + path, async ({ page }) => {
    await page.addInitScript(() => {
      function blocked() { throw new DOMException("blocked", "SecurityError"); }
      Object.defineProperty(window, "localStorage", { get: blocked });
      Object.defineProperty(Document.prototype, "cookie", { get: blocked, set: blocked });
    });
    await page.goto(path);
    await expect(page).toHaveURL("/?next=" + encodeURIComponent(path));
    await expect(page.locator("#access-code")).toBeVisible();
    await expect(page.locator("footer .footer-links")).toBeHidden();
  });
}
