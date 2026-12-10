import { test, expect } from "@playwright/test";

test.use({ javaScriptEnabled: false });
test.beforeEach(async ({ page }) => {
  await page.route("https://www.youtube-nocookie.com/**", route => route.abort());
});

test("the root contains the guide even when scripts cannot run", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /웹에서 찾아보고,\s*배운 한자를 복습해요/ })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "웹사이트 접속 코드" })).toBeVisible();
  await expect(page.getByText("학습 패키지 구매 후, PDF 책 2쪽에 있는 접속 코드를 넣어 주세요", { exact: true })).toBeVisible();
  await expect(page.locator("#study-intro iframe")).toHaveAttribute("src", /\/embed\/Slj7vDIhslU$/);
  await expect(page.locator("#web-guide iframe")).toHaveAttribute("src", /\/embed\/lDpCVK0KJD8$/);
  await expect(page.locator("#guide-examples a[href^='/kanji/']")).toHaveCount(0);
  await expect(page.getByText("마나보 학습 방법")).toHaveCount(0);
});

test("the guide has learning content without entry or purchase markup even without scripts", async ({ page }) => {
  await page.goto("/guide/");
  await expect(page).toHaveURL("/guide/");
  await expect(page.getByRole("heading", { name: /웹에서 찾아보고,\s*배운 한자를 복습해요/ })).toBeVisible();
  await expect(page.locator("#study-intro iframe")).toHaveAttribute("src", /\/embed\/Slj7vDIhslU$/);
  await expect(page.locator("#web-guide iframe")).toHaveAttribute("src", /\/embed\/lDpCVK0KJD8$/);
  await expect(page.locator(".guide-entry, .guide-buy-end")).toHaveCount(0);
  await expect(page.locator(".guide-sample-card")).toHaveCount(12);
});
