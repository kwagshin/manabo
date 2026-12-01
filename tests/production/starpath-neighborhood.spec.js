import { test, expect } from "@playwright/test";

for (const width of [390, 1280]) {
  test(`neighbor navigation preserves pieces, forms and history at ${width}px`, async ({ page }) => {
    await page.setViewportSize({width, height: 844});
    const paths = [];
    page.on("request", req => paths.push(decodeURI(new URL(req.url()).pathname)));
    await page.goto("/learn/game/#門");
    await page.getByRole("button", {name: "거부", exact: true}).click();
    const map = page.locator("#map");
    const heading = page.locator(".board-key").getByRole("heading", {level: 2});
    await expect(heading).toHaveText("이 한자를 이루는 조각");
    const move = async (glyph, kind) => {
      await map.locator(`.${kind}[data-k="${glyph}"]`).first().click();
      await expect(map.locator(".cur")).toHaveAttribute("data-k", glyph);
    };
    await move("間","rel");
    await move("簡","rel");
    await expect(page.locator("#piece-notes")).toContainText("竹 (죽관머리 𥫗)");
    await expect(page.locator("#piece-notes")).toContainText("𥫗 + 間");
    await move("𥫗","part");
    await expect(heading).toHaveText("이 조각이 들어간 한자");
    await move("竹","part");
    await page.goBack();
    await expect(map.locator(".cur")).toHaveAttribute("data-k", "𥫗");
    await expect(heading).toHaveText("이 조각이 들어간 한자");
    await move("等","rel");
    await expect(heading).toHaveText("이 한자를 이루는 조각");
    expect(paths.filter(p => p.startsWith("/kanji/"))).toEqual([...new Set(["/kanji/門/", "/kanji/間/", "/kanji/簡/", "/kanji/𥫗/", "/kanji/竹/", "/kanji/等/"])]);
    expect(paths.some(p => /search\.json|kanji-index|quiz-image|\/media\//.test(p))).toBe(false);
    await page.goto("/learn/game/#森");
    await expect(map.locator('.part[data-k="木"]')).toHaveCount(3);
    await expect(page.locator("#piece-notes")).toContainText("겹쳐 보이는 조각");
    await move("林","part");
    await expect(map.locator('.part[data-k="木"]')).toHaveCount(2);
    await expect(map.locator('.rel[data-k="森"]')).toHaveCount(1);
    await page.goto("/learn/game/#晴");
    await expect(page.locator("#piece-notes")).toContainText("日 + 靑");
    await expect(page.locator("#piece-notes")).toContainText("日 + 青");
    await page.goto("/learn/game/#卵");
    await expect(map.getByRole("button", {name:"닮은 한자 卯, 이 별로 이동"})).toBeVisible();
    await move("卯","part");
    await expect(map.getByRole("button",{name:"닮은 한자 卵, 이 별로 이동"})).toBeVisible();
  });
}
test("one failed neighborhood can be retried and an older response cannot replace a new search", async ({page}) => {
  let fail = true;
  await page.route(url => decodeURI(url.pathname) === "/kanji/門/", route => fail ? route.fulfill({status:503,body:""}) : route.continue());
  await page.goto("/learn/game/#門");
  await expect(page.locator("#map-status")).toBeVisible();
  fail = false;
  await page.locator("#map-status button").click();
  await expect(page.locator("#map .cur")).toHaveAttribute("data-k","門");
  let release;
  const paused = new Promise(resolve => {release = resolve;});
  await page.route(url => decodeURI(url.pathname) === "/kanji/間/", async route => {await paused; await route.continue();});
  try {
    await page.locator('.rel[data-k="間"]').click();
    await page.locator("#star-query").fill("나무 목");
    await page.getByRole("option").first().click();
    await expect(page.locator("#map .cur")).toHaveAttribute("data-k","木");
  } finally {release();}
  await page.waitForLoadState("networkidle");
  await expect(page.locator("#map .cur")).toHaveAttribute("data-k","木");
});
