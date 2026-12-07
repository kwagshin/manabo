import { test, expect } from "@playwright/test";

test.use({ javaScriptEnabled: false });

for (const ch of ["右", "森", "卵", "門"]) {
  test(`${ch} only shows the Starpath link and guide in the related section without JavaScript`, async ({ page }) => {
    await page.goto(`/kanji/${encodeURIComponent(ch)}/`);
    const section = page.locator(".entry-related");
    await expect(section.getByRole("heading")).toHaveText(["관련 한자"]);
    const link = section.getByRole("link");
    await expect(link).toHaveCount(1);
    await expect(link).toHaveAccessibleName(`${ch}의 한자 별길 펼쳐보기 (새 창)`);
    await expect(link).toHaveAttribute("href", `/learn/game/#${encodeURIComponent(ch)}`);
    await expect(section.getByRole("list")).toHaveCount(0);
    await expect(section.locator(":scope > p")).toHaveText([
      `${ch}에서 시작해 이 한자를 이루는 조각과 그 조각이 들어간 다른 한자를 따라가 보세요.`,
      "홈페이지 상단, [한자 학습] - [한자 별길]로 바로 찾아갈 수 있어요.",
    ]);
  });
}

test("the first HTML of kanji pages has no load-error or retry wording", async ({ page }) => {
  for (const path of ["/kanji/木/", "/kanji/車/", "/kanji/卵/", "/kanji/compare/trees/"]) {
    const response = await page.request.get(encodeURI(path));
    expect(response.status(), path).toBe(200);
    // Script source is not page text; the media scripts build these messages only after a failure.
    const markup = (await response.text()).replace(/<script\b[\s\S]*?<\/script>/g, "");
    expect(markup, path).toContain("획순");
    for (const phrase of ["불러오지 못했", "다시 시도"]) expect(markup, path).not.toContain(phrase);
  }
});
