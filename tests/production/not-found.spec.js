import { expect, test } from "@playwright/test";

test("missing pages return HTTP 404 and a route back to the catalog", async ({page}) => {
  for (const path of ["/nope", "/kanji/あ/", "/previews/intro/"]) {
    const response = await page.goto(path);
    expect(response.status()).toBe(404);
    await expect(page.getByRole("heading", {name:"페이지를 찾을 수 없어요"})).toBeVisible();
    await expect(page.getByRole("link", {name:"홈으로",exact:true})).toHaveAttribute("href","/");
    await page.getByRole("link", {name:"한자 도감으로",exact:true}).click();
    await expect(page.getByRole("heading", {name:"한자 도감",exact:true})).toBeVisible();
  }
});
