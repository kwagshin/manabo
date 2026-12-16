import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("manabo-analytics-consent-v1", JSON.stringify({ choice: "denied", at: Date.now() })));
});

for (const width of [390, 1280]) {
  test("회독 카드와 학습 복귀 링크 정렬 " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    async function layout(path) {
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      return page.locator(".story-exit, .info-page.vocab-page").evaluateAll(nodes =>
        nodes.map(node => [node.offsetLeft, node.offsetWidth, node.offsetTop]));
    }
    const words = await layout("/learn/words/");
    expect(words).toHaveLength(2);
    expect(await layout("/learn/review/")).toEqual(words);
    await page.locator("#review-start").click();
    await expect(page.locator("#review-art")).toBeHidden();
    await page.keyboard.press("Space");
    await expect(page.locator("#review-info")).toContainText("교재 번호");
    const img = page.locator("#review-art img");
    await expect(img).toHaveAttribute("src", /image2/);
    await img.evaluate(node => node.decode());
    await page.locator("#review-art button").click();
    await expect(img).toHaveAttribute("src", /image1/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.locator(".story-exit").click();
    await expect(page.locator(".review-tile")).toBeVisible();
  });
}

test("단어 회독에서 정답 공개, 이전 단어, 다시 보기, 완료와 다음 세트", async ({ page }) => {
  await page.goto("/learn/");
  await page.locator(".review-tile").click();
  await page.locator('[value="words"]').check();
  await page.locator("#review-levels label").first().click();
  await expect(page.locator("#review-start")).toBeDisabled();
  await page.locator("#review-levels label").first().click();
  await page.locator("#review-levels label").last().click();
  await page.locator("#review-sizes label").first().click();
  await page.locator("#review-start").click();
  await expect(page.locator("#review-range")).toHaveText("N5 · N1");
  const glyph = page.locator("#review-glyph");
  const first = await glyph.innerText();
  await expect(glyph.locator("rt")).toHaveCount(0);
  await page.locator("#review-reveal").click();
  await expect(glyph.locator("rt").first()).toBeVisible();
  await expect(page.locator("#review-info")).toContainText("교재 번호");
  await page.locator("#review-retry").click();
  await page.locator("#review-undo").click();
  await expect(glyph).toHaveText(first);
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowLeft");
  for (let i = 0; i < 10; i++) {
    if (i === 9) await expect(glyph).toHaveText(first);
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowRight");
  }
  await expect(page.locator("#review-done h2")).toHaveText("1회독 완료");
  await page.locator("#review-repeat").click();
  await expect(glyph).toHaveText(first);
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowRight");
  }
  await page.locator("#review-next").click();
  await expect(page.locator("#review-known")).toHaveText("알아요 0 / 10");
  await page.locator("#review-exit").click();
  await expect(page.locator("#review-start")).toBeVisible();
});
