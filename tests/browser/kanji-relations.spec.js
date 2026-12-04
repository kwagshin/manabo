import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { starGraph } from "../../previews/starpath/scripts/graph.mjs";

const read = async name => JSON.parse(await readFile(new URL(`../../data/source/${name}.json`, import.meta.url), "utf8"));
const rows = await read("kanji");
const nodes = starGraph(rows, await read("media"));
const catalog = new Map(rows.map(row => [row["한자"], row]));
// The Starpath game shows these as links beside a character, with these names.
const sideLabels = { similar: "닮은 한자", comparison: "모양 비교", form: "다른 글자꼴", game: "탐색 연결" };
const relation = (info, glyph) => info[glyph]?.[0];

test.use({ javaScriptEnabled: false });

for (const ch of ["木", "卵", "森"]) {
  test(`${ch} shows its pieces, related characters and range neighbours without JavaScript`, async ({ page }) => {
    await page.goto(`/kanji/${encodeURIComponent(ch)}/`);
    const section = page.locator(".entry-related");
    const node = nodes.get(ch);
    async function expectList(name, glyphs) {
      const list = section.getByRole("list", { name, exact: true });
      if (!glyphs.length) return expect(list, name).toHaveCount(0);
      const items = list.locator(":scope > li");
      expect(await items.locator('[lang="ja"]').allTextContents(), name).toEqual(glyphs);
      for (const [index, glyph] of glyphs.entries()) {
        const link = items.nth(index).getByRole("link");
        if (glyph === ch || !catalog.has(glyph)) {
          await expect(link, `${name} ${glyph}`).toHaveCount(0);
          continue;
        }
        await expect(link, `${name} ${glyph}`).toHaveAttribute("href", `/kanji/${glyph}/`);
        await expect(link, `${name} ${glyph}`).toContainText(catalog.get(glyph)["훈, 음"]);
      }
    }

    await expectList("이 한자를 이루는 조각", node.c.filter(k => ![...Object.keys(sideLabels), "overlap"].includes(relation(node.downInfo, k))));
    for (const [glyph, [kind, note]] of Object.entries(node.downInfo)) {
      if (kind === "overlap") await expect(section).toContainText(`겹쳐 보이는 조각 ${glyph} · ${note}`);
    }
    const sides = Object.entries({ ...node.downInfo, ...node.upInfo });
    for (const [kind, label] of Object.entries(sideLabels)) {
      await expectList(label, sides.filter(([, [k]]) => k === kind).map(([glyph]) => glyph));
    }
    const containing = node.up.filter(k => !(relation(node.upInfo, k) in sideLabels));
    await expectList("이 조각이 들어간 한자", containing.slice(0, 40));
    const all = section.getByRole("link", { name: `이 조각이 들어간 한자 ${containing.length}자 모두 한자 별길에서 보기 (새 창)` });
    if (containing.length > 40) await expect(all).toHaveAttribute("href", `/learn/game/#${encodeURIComponent(ch)}`);
    else await expect(all).toHaveCount(0);

    for (const [key, field] of [["grade", "학년"], ["jlpt", "등급"]]) {
      const value = catalog.get(ch)[field];
      const range = rows.filter(row => row[field] === value);
      expect(range.every(row => Number.isInteger(row["문부성"]))).toBe(true);
      const ordered = range.sort((a, b) => a["문부성"] - b["문부성"]).map(row => row["한자"]);
      const index = ordered.indexOf(ch);
      await expectList(`${value} 상용한자순`, ordered.slice(Math.max(0, index - 3), index + 4));
      await expect(section.getByRole("list", { name: `${value} 상용한자순` }).locator('[aria-current="true"]')).toContainText(ch);
      await expect(section.getByRole("link", { name: `${value} 한자 모아 보기` })).toHaveAttribute("href", `/kanji/?${key}=${encodeURIComponent(value)}`);
    }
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

test.describe("with JavaScript", () => {
  test.use({ javaScriptEnabled: true });

  test("a related character opens its page and the page offers the way back", async ({ page }) => {
    await page.goto(`/kanji/${encodeURIComponent("森")}/`);
    await page.locator(".entry-related").getByRole("list", { name: "이 한자를 이루는 조각", exact: true }).getByRole("link").first().click();
    await expect(page.locator("[data-entry-kanji]")).toHaveAttribute("data-entry-kanji", "木");
    await page.getByRole("link", { name: "이전 한자 森" }).click();
    await expect(page.locator("[data-entry-kanji]")).toHaveAttribute("data-entry-kanji", "森");
  });
});
