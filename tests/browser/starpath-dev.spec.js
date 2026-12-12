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

const pairs = locator => locator.evaluateAll(nodes => nodes.map(node => [node.dataset.k, node.dataset.relation]));
const formerSidebarLinks = {
  円: { pieces: ["冂"] },
  竹: { forms: ["𥫗"] },
  局: { pieces: ["尸", "口"], comparisons: ["句"] },
  卵: { comparisons: ["卯"] },
  璽: { pieces: ["玉"] },
  釜: { pieces: ["父"], comparisons: ["金"] },
  凹: { pieces: ["凵"] },
  凸: { comparisons: ["凵"] },
  爪: { forms: ["爫"] },
};
for (const [kanji, {pieces = [], comparisons = [], forms = []}] of Object.entries(formerSidebarLinks)) {
  test(`${kanji} separates its former sidebar links on the map`, async ({ page }) => {
    await page.goto("/learn/game/#" + encodeURIComponent(kanji));
    const map = page.locator("#map");
    const current = map.locator(".cur");
    await expect(current).toHaveAttribute("data-k", kanji);
    const parts = map.locator(".part");
    await expect(parts).toHaveCount(pieces.length);
    expect(await pairs(parts)).toEqual(pieces.map(glyph => [glyph, "shape"]));
    await expect(page.locator("#piece-notes .piece-links button[data-k]")).toHaveCount(0);
    for (const [kind, glyphs] of [["comparison", comparisons], ["form", forms]]) {
      const stars = map.locator(`.rel[data-relation="${kind}"][data-adjacent]`);
      await expect(stars).toHaveCount(glyphs.length);
      expect(await pairs(stars)).toEqual(glyphs.map(glyph => [glyph, kind]));
      for (const glyph of glyphs) {
        await map.locator(`.rel[data-relation="${kind}"][data-k="${glyph}"]`).click();
        await expect(current).toHaveAttribute("data-k", glyph);
        await page.goBack();
        await expect(current).toHaveAttribute("data-k", kanji);
      }
    }
  });
}

test("stars with map relations or no candidates keep their map", async ({ page }) => {
  await page.goto("/learn/game/#" + encodeURIComponent("亅"));
  await expect(page.locator("#map .cur")).toHaveAttribute("data-k", "亅");
  await expect(page.locator("#map .rel, #map .part")).toHaveCount(0);
  await page.goto("/learn/game/#" + encodeURIComponent("文"));
  await expect(page.locator("#map .cur")).toHaveAttribute("data-k", "文");
  await expect(page.locator("#map .rel")).toHaveCount(5);
  await expect(page.locator("#map .part")).toHaveCount(2);
  await page.goto("/learn/game/#" + encodeURIComponent("森"));
  await expect(page.locator("#piece-notes")).toContainText("林 · 木 세 개 중 두 개를 함께 보면 林이에요.");
  await expect(page.locator('#map .rel[data-k="林"][data-relation="overlap"]')).toBeVisible();
  await expect(page.locator('#map .part[data-k="林"]')).toHaveCount(0);
});

test("a form star opens the same view as the shortcut for its containing kanji", async ({ page }) => {
  await page.goto("/learn/game/#" + encodeURIComponent("竹"));
  await page.locator('#map .rel[data-k="𥫗"][data-relation="form"]').click();
  await expect(page.locator("#map .cur")).toHaveAttribute("data-k", "𥫗");
  await expect(page.locator("#map-heading")).toHaveText("이 조각이 들어간 한자");
  await page.goBack();
  await expect(page.locator("#map .cur")).toHaveAttribute("data-k", "竹");
  await page.getByRole("button", { name: "𥫗 꼴로 들어간 한자 24자 보기" }).click();
  await expect(page.locator("#map .cur")).toHaveAttribute("data-k", "𥫗");
  await expect(page.locator("#map-heading")).toHaveText("이 조각이 들어간 한자");
});

test("keyboard Enter on a comparison star moves to it", async ({ page }) => {
  await page.goto("/learn/game/#" + encodeURIComponent("局"));
  const comparison = page.getByRole("button", { name: "모양이 닮은 한자 句, 이 별로 이동" });
  await comparison.focus();
  await expect(comparison).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#map .cur")).toHaveAttribute("data-k", "句");
});

for (const width of [390, 1280]) {
  test("吉 separates its components from containing and lookalike kanji at " + width + "px", async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.addInitScript(() => localStorage.setItem("manabo-analytics-consent-v1", JSON.stringify({ choice: "denied", at: Date.now() })));
    await page.goto("/learn/game/#" + encodeURIComponent("吉"));

    const map = page.locator("#map");
    const current = map.locator(".cur");
    await expect(current).toHaveAttribute("data-k", "吉");
    await expect(map.locator(".part")).toHaveCount(2);
    expect(await pairs(map.locator(".part"))).toEqual([["士", "piece"], ["口", "piece"]]);
    await expect(page.locator("#map-comparison-key")).toHaveText("모양이 닮은 한자");
    await expect(page.locator("#map-comparison-key")).toBeVisible();
    await expect(page.locator("#piece-notes .piece-links button")).toHaveCount(0);

    const similar = map.locator('.rel[data-relation="comparison"]');
    await expect(similar).toHaveCount(2);
    expect(await pairs(similar)).toEqual([["周", "comparison"], ["喜", "comparison"]]);
    await expect(similar.first()).toHaveCSS("border-top-style", "dashed");

    for (const [glyph, components, reverseKind] of [
      ["結", ["糸", "吉"], "part"],
      ["周", ["土", "口", "冂"], "rel"],
      ["喜", ["壴", "口"], "rel"],
    ]) {
      await map.locator('.rel[data-k="' + glyph + '"]').click();
      await expect(current).toHaveAttribute("data-k", glyph);
      const parts = map.locator(".part");
      await expect(parts).toHaveCount(components.length);
      expect((await pairs(parts)).map(([k]) => k)).toEqual(components);
      const reverse = map.locator("." + reverseKind + '[data-k="吉"]');
      await reverse.click();
      await expect(current).toHaveAttribute("data-k", "吉");
    }
  });
}
