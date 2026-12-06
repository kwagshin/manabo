import { test, expect } from "@playwright/test";

test("the development server opens the current Starpath from the study menu", async ({ page }) => {
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/learn/");
  const link = page.getByRole("link", { name: "한자 별길", exact: true });
  await expect(link.locator("img")).toBeVisible();
  await expect.poll(() => link.locator("img").evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
  await link.click();
  await expect(page).toHaveURL(/\/learn\/game\/$/);
  await expect(page.locator("#map .cur")).toHaveAttribute("data-k", "門");
  await page.goto("/learn/game/#%E7%81%AC");
  await expect(page.locator('#map .rel[data-k="魚"]')).toBeVisible();
  await page.locator('#map .rel[data-k="魚"]').click();
  await expect(page.locator("#map .cur")).toHaveAttribute("data-k", "魚");
  expect(errors).toEqual([]);
});

const sideOnly = {
  円: [["冂", "game"]],
  竹: [["𥫗", "form"]],
  局: [["尸", "game"], ["口", "game"], ["句", "comparison"]],
  卵: [["卯", "similar"]],
  璽: [["玉", "game"]],
  釜: [["父", "game"], ["金", "game"]],
  凹: [["凵", "game"]],
  凸: [["凵", "game"]],
  爪: [["爫", "form"]],
};
const pairs = locator => locator.evaluateAll(nodes => nodes.map(node => [node.dataset.k, node.dataset.relation]));

for (const [kanji, expected] of Object.entries(sideOnly)) {
  test(`${kanji} shows its sidebar candidates as dashed map stars`, async ({ page }) => {
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto("/learn/game/#" + encodeURIComponent(kanji));
    await expect(page.locator("#map .cur")).toHaveAttribute("data-k", kanji);
    const candidates = page.locator("#map .rel[data-side]");
    await expect(candidates).toHaveCount(expected.length);
    expect(await pairs(candidates)).toEqual(expected);
    expect(await pairs(page.locator("#piece-notes .piece-links button[data-k]"))).toEqual(expected);
    await expect(page.locator("#map .rel:not([data-side]), #map .part")).toHaveCount(0);
    await expect(page.locator("#map-side-key")).toBeVisible();
    for (const [glyph, kind] of expected) {
      const star = page.locator(`#map .rel[data-side][data-k="${glyph}"]`);
      await expect(star.locator("small")).toHaveText(await page.locator(`.piece-links button[data-k="${glyph}"] small`).textContent());
      await expect(star).toHaveAttribute("data-relation", kind);
      await star.click();
      await expect(page.locator("#map .cur")).toHaveAttribute("data-k", glyph);
      await page.goBack();
      await expect(page.locator("#map .cur")).toHaveAttribute("data-k", kanji);
    }
    expect(errors).toEqual([]);
  });
}

test("stars with map relations or no candidates keep their map", async ({ page }) => {
  await page.goto("/learn/game/#" + encodeURIComponent("亅"));
  await expect(page.locator("#map .cur")).toHaveAttribute("data-k", "亅");
  await expect(page.locator("#map .rel, #map .part")).toHaveCount(0);
  await expect(page.locator("#map-side-key")).toBeHidden();
  await page.goto("/learn/game/#" + encodeURIComponent("文"));
  await expect(page.locator("#map .cur")).toHaveAttribute("data-k", "文");
  await expect(page.locator("#map .rel")).toHaveCount(5);
  await expect(page.locator("#map .part")).toHaveCount(2);
  await expect(page.locator("#map [data-side]")).toHaveCount(0);
  await expect(page.locator("#map-side-key")).toBeHidden();
});

test("a form candidate on the map opens the same view as the sidebar button", async ({ page }) => {
  await page.goto("/learn/game/#" + encodeURIComponent("竹"));
  await page.locator('#map .rel[data-side][data-k="𥫗"]').click();
  await expect(page.locator("#map .cur")).toHaveAttribute("data-k", "𥫗");
  const mapView = await page.locator("#map-heading").textContent();
  await page.goBack();
  await expect(page.locator("#map .cur")).toHaveAttribute("data-k", "竹");
  await page.locator('.piece-links button[data-k="𥫗"]').click();
  await expect(page.locator("#map .cur")).toHaveAttribute("data-k", "𥫗");
  await expect(page.locator("#map-heading")).toHaveText(mapView);
  expect(await page.evaluate(() => history.state?.starpathFromPiece)).toBe(true);
});

test("keyboard Enter on a candidate moves to it", async ({ page }) => {
  await page.goto("/learn/game/#" + encodeURIComponent("局"));
  await page.locator('#map .rel[data-side][data-k="口"]').focus();
  await page.keyboard.press("Tab");
  await expect(page.locator('#map .rel[data-side][data-k="句"]')).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#map .cur")).toHaveAttribute("data-k", "句");
});
