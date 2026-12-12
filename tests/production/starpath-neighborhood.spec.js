import { test, expect } from "@playwright/test";

for (const width of [390, 1280]) {
  test(`neighbor navigation preserves pieces, forms and history at ${width}px`, async ({ page }) => {
    await page.setViewportSize({width, height: 844});
    const paths = [];
    page.on("request", req => paths.push(decodeURI(new URL(req.url()).pathname)));
    await page.goto("/learn/game/#門");
    await page.getByRole("button", {name: "거부", exact: true}).click();
    const map = page.locator("#map");
    const boardKey = page.locator(".board-key");
    const heading = boardKey.getByRole("heading", {level: 2});
    const notes = page.locator("#piece-notes");
    await expect(heading).toHaveText("이 한자를 이루는 조각");
    await expect(boardKey.getByText("이 조각이 들어간 한자", {exact: true})).toHaveCount(0);
    await expect(notes).not.toContainText(/부수 |부수가 다른 한자/);
    const move = async (glyph, kind) => {
      await map.locator(`.${kind}[data-k="${glyph}"]`).first().click();
      await expect(map.locator(".cur")).toHaveAttribute("data-k", glyph);
    };
    await move("間","rel");
    await move("簡","rel");
    await expect(notes).toContainText("𥫗 + 間");
    await expect(notes).not.toContainText("竹 (죽관머리 𥫗)");
    await move("𥫗","part");
    await expect(heading).toHaveText("이 조각이 들어간 한자");
    await expect(map.locator('.part[data-k="竹"]')).toHaveCount(0);
    const forms = map.locator('.rel[data-relation="form"]');
    await forms.click();
    await expect(map.locator(".cur")).toHaveAttribute("data-k", "竹");
    await expect(map.locator('.part[data-k="𥫗"]')).toHaveCount(0);
    await expect(map.locator('.rel[data-k="𥫗"]')).toHaveCount(1);
    await expect(forms).toHaveAttribute("data-k", "𥫗");
    await expect(page.getByRole("button", {name:"𥫗 꼴로 들어간 한자 24자 보기"})).toBeVisible();
    await page.goBack();
    await expect(map.locator(".cur")).toHaveAttribute("data-k", "𥫗");
    await expect(heading).toHaveText("이 조각이 들어간 한자");
    await move("等","rel");
    await expect(heading).toHaveText("이 한자를 이루는 조각");
    expect(paths.filter(p => p.startsWith("/kanji/"))).toEqual([...new Set(["/kanji/門/", "/kanji/間/", "/kanji/簡/", "/kanji/𥫗/", "/kanji/竹/", "/kanji/等/"])]);
    expect(paths.some(p => /search\.json|kanji-index|quiz-image|\/media\//.test(p))).toBe(false);
    await page.goto("/learn/game/#竹");
    await page.getByRole("button", {name:"𥫗 꼴로 들어간 한자 24자 보기"}).click();
    await expect(map.locator(".cur")).toHaveAttribute("data-k","𥫗");
    await move("算","rel");
    await page.goBack();
    await expect(map.locator(".cur")).toHaveAttribute("data-k","𥫗");
    await page.goForward();
    await expect(map.locator(".cur")).toHaveAttribute("data-k","算");
    await page.goto("/learn/game/#森");
    await expect(map.locator('.part[data-k="木"]')).toHaveCount(3);
    await expect(page.locator("#piece-notes")).toContainText("林 · 木 세 개 중 두 개를 함께 보면 林이에요.");
    await expect(page.locator("#piece-notes")).not.toContainText("겹쳐 보이는 조각");
    await move("林","rel");
    await expect(map.locator('.part[data-k="木"]')).toHaveCount(2);
    await expect(map.locator('.rel[data-k="森"]')).toHaveCount(1);
    await page.goto("/learn/game/#晴");
    await expect(page.locator("#piece-notes")).toContainText("日 + 靑");
    await expect(page.locator("#piece-notes")).toContainText("日 + 青");
    await page.goto("/learn/game/#卵");
    await expect(map.locator('.part[data-k="卯"]')).toHaveCount(0);
    await expect(map.locator('.rel[data-k="卯"][data-relation="comparison"]')).toBeVisible();
    await expect(notes.locator(".piece-links")).toHaveCount(0);
    await move("卯", "rel");
    await expect(map.getByRole("button", {name: "모양이 닮은 한자 卵, 이 별로 이동"})).toBeVisible();
    for (const glyph of ["問", "聞", "闘"]) {
      await page.goto("/learn/game/#" + glyph);
      await expect(map.locator(".cur")).toHaveAttribute("data-k", glyph);
      await expect(notes).not.toContainText(/부수 |부수가 다른 한자/);
    }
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

test("Starpath search resolves printed numbers, kana, aliases and duplicate names", async ({page}) => {
  await page.goto("/learn/game/#龘");
  await expect(page.locator("#map-status")).toContainText("龘은 별길에 없어");
  await page.locator("#map-status button").click();
  const input = page.locator("#star-query");
  for (const [query, glyph] of [["2174","𥫗"], ["죽관","𥫗"], ["もん","門"], ["モン","門"], ["みえる","見"], ["𠮟","叱"], ["填","塡"]]) {
    await input.fill(query);
    const entry = page.locator(`#star-matches [data-k="${glyph}"]`);
    await expect(entry).toBeVisible();
    await entry.click();
    await expect(page.locator("#map-location")).toHaveText(glyph);
  }
  await input.fill("あげる");
  await expect(page.getByRole("option")).toHaveCount(3);
  await expect(page.getByRole("option").last()).toHaveAttribute("data-k", "上");
  await input.fill("대 죽");
  await expect(page.getByRole("option")).toHaveCount(2);
  await input.press("Enter");
  await expect(input).toHaveAttribute("aria-activedescendant","star-match-0");
  await input.press("ArrowDown");
  const target = await page.getByRole("option", {selected:true}).getAttribute("data-k");
  await input.press("Enter");
  await expect(page.locator("#map .cur")).toHaveAttribute("data-k",target);
});

test("a dense map has a touch-sized list and a failed card image can be retried", async ({page}) => {
  await page.setViewportSize({width:320,height:568});
  await page.goto("/learn/game/#木");
  await page.getByRole("button", {name:"거부", exact:true}).click();
  const list = page.locator(".star-touch-list");
  await list.locator("summary").click();
  const target = list.locator("button").first();
  const glyph = await target.textContent();
  expect((await target.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await target.click();
  const current = page.locator("#map .cur");
  await expect(current).toHaveAttribute("data-k",glyph);
  let fail = true;
  await page.route("**/media/image1/*.webp", route => fail ? route.fulfill({status:503,body:""}) : route.continue());
  await current.click();
  const art = page.locator("#artwork");
  await expect(art).toContainText("그림을 불러오지 못했어요");
  fail = false;
  await art.getByRole("button", {name:"다시 시도"}).click();
  await expect.poll(() => art.locator("img").evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
});

test.describe("small touch screens", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 568 } });
  test("sparse stars and dense-list destinations remain reachable by touch", async ({ page }) => {
    await page.goto("/learn/game/#間");
    await page.getByRole("button", {name: "거부", exact: true}).tap();
    const map = page.locator("#map"), list = page.locator(".star-touch-list");
    const current = map.locator(".cur");
    await expect(current).toHaveAttribute("data-k", "間");
    const smallest = elements => Math.min(...elements.flatMap(element => {
      const {width, height} = element.getBoundingClientRect();
      return [width, height];
    }));
    expect(await map.locator("button").evaluateAll(smallest)).toBeGreaterThanOrEqual(44);
    await expect(list).toBeHidden();
    await map.locator('.rel[data-k="簡"]').tap();
    await expect(current).toHaveAttribute("data-k", "簡");

    await page.goto("/learn/game/#金");
    await expect(current).toHaveAttribute("data-k", "金");
    expect(await map.evaluate(element => {
      const bounds = element.getBoundingClientRect();
      return [...element.querySelectorAll(".rel")].every(star => {
        const box = star.getBoundingClientRect();
        return box.left >= bounds.left && box.right <= bounds.right &&
          box.top >= bounds.top && box.bottom <= bounds.bottom;
      });
    })).toBe(true);
    await list.locator("summary").tap();
    const choices = list.locator(".touch-choices");
    expect(await choices.locator("button").evaluateAll(smallest)).toBeGreaterThanOrEqual(44);
    expect(await choices.evaluate(el => el.scrollHeight > el.clientHeight && el.scrollWidth === el.clientWidth)).toBe(true);
    const relatives = list.getByRole("group", {name: "이 조각이 들어간 한자"});
    const containingStars = map.locator(".rel:not([data-adjacent])");
    const comparisonStars = map.locator('.rel[data-relation="comparison"]');
    const comparisons = list.getByRole("group", {name: "모양이 닮은 한자"});
    await expect(relatives.locator("button")).toHaveCount(await containingStars.count());
    await expect(comparisons.locator("button")).toHaveCount(await comparisonStars.count());
    const last = relatives.locator("button").last(), lastGlyph = await last.getAttribute("data-k");
    await last.tap();
    await expect(current).toHaveAttribute("data-k", lastGlyph);
    await page.goBack();
    await expect(current).toHaveAttribute("data-k", "金");
    await list.locator("summary").tap();
    await comparisons.getByRole("button", {name: "釜, 이 별로 이동"}).tap();
    await expect(current).toHaveAttribute("data-k", "釜");
    await page.goBack();
    await expect(current).toHaveAttribute("data-k", "金");
    await list.locator("summary").tap();
    await list.getByRole("group", {name: "이 한자를 이루는 조각"}).getByRole("button", {name: "人, 이 별로 이동"}).tap();
    await expect(current).toHaveAttribute("data-k", "人");
    await expect(page.locator("#map-heading")).toHaveText("이 조각이 들어간 한자");
  });
});

test("Enter waits for a new reading without selecting an earlier suggestion", async ({page}) => {
  let release;
  const paused = new Promise(resolve => { release = resolve; });
  await page.route("**/data/kana-search.json", async route => { await paused; await route.continue(); });
  try {
    await page.goto("/learn/game/#門");
    const input = page.locator("#star-query");
    await input.fill("대 죽");
    await expect(page.getByRole("option")).toHaveCount(2);
    await input.press("ArrowDown");
    await input.fill("あいだ");
    await input.press("Enter");
    await expect(page.locator("#map .cur")).toHaveAttribute("data-k","門");
  } finally { release(); }
  await expect(page.locator("#map .cur")).toHaveAttribute("data-k","間");
});
