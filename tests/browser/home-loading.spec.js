import { test, expect } from "@playwright/test";

test.use({ javaScriptEnabled: false });

test("the root offers a guide link when scripts cannot run", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "마나보 이용 가이드로 이동" })).toHaveAttribute("href", "/guide/");
  await expect(page.getByText("마나보 학습 방법")).toHaveCount(0);
});
