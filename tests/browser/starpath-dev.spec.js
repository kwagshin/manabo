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
const kindWords = ["탐색 연결", "모양 비교", "닮은 한자", "다른 글자꼴", "모양으로 확인한 조각", "겹쳐 보이는 조각", "별길에서 쓰는 글자꼴"];
const pairs = locator => locator.evaluateAll(nodes => nodes.map(node => [node.dataset.k, node.dataset.relation]));
async function expectNoKindWords(page) {
  const shown = await page.locator(".starpath").innerText();
  for (const word of kindWords) expect(shown).not.toContain(word);
}

for (const [kanji, expected] of Object.entries(sideOnly)) {
  test(`${kanji} shows its sidebar candidates as map pieces`, async ({ page }) => {
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto("/learn/game/#" + encodeURIComponent(kanji));
    await expect(page.locator("#map .cur")).toHaveAttribute("data-k", kanji);
    const pieces = page.locator("#map .part");
    await expect(pieces).toHaveCount(expected.length);
    expect(await pairs(pieces)).toEqual(expected);
    expect(await pairs(page.locator("#piece-notes .piece-links button[data-k]"))).toEqual(expected);
    await expect(page.locator("#map .rel")).toHaveCount(0);
    await expectNoKindWords(page);
    for (const [glyph] of expected) {
      await page.locator(`#map .part[data-k="${glyph}"]`).click();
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
  await page.goto("/learn/game/#" + encodeURIComponent("文"));
  await expect(page.locator("#map .cur")).toHaveAttribute("data-k", "文");
  await expect(page.locator("#map .rel")).toHaveCount(5);
  await expect(page.locator("#map .part")).toHaveCount(2);
  await page.goto("/learn/game/#" + encodeURIComponent("森"));
  await expect(page.locator("#piece-notes")).toContainText("林 · 木 세 개 중 두 개를 함께 보면 林이에요.");
  await expectNoKindWords(page);
});

test("a candidate piece opens the same view as the sidebar button", async ({ page }) => {
  await page.goto("/learn/game/#" + encodeURIComponent("竹"));
  await page.locator('#map .part[data-k="𥫗"]').click();
  await expect(page.locator("#map .cur")).toHaveAttribute("data-k", "𥫗");
  await expect(page.locator("#map-heading")).toHaveText("이 조각이 들어간 한자");
  await page.goBack();
  await expect(page.locator("#map .cur")).toHaveAttribute("data-k", "竹");
  await page.locator('.piece-links button[data-k="𥫗"]').click();
  await expect(page.locator("#map .cur")).toHaveAttribute("data-k", "𥫗");
  await expect(page.locator("#map-heading")).toHaveText("이 조각이 들어간 한자");
});

test("keyboard Enter on a candidate piece moves to it", async ({ page }) => {
  await page.goto("/learn/game/#" + encodeURIComponent("局"));
  await page.locator('#map .part[data-k="口"]').focus();
  await page.keyboard.press("Tab");
  await expect(page.locator('#map .part[data-k="句"]')).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#map .cur")).toHaveAttribute("data-k", "句");
});
