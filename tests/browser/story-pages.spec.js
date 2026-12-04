import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

const stories = JSON.parse(await readFile(new URL("../../data/source/stories.json", import.meta.url), "utf8"));
const normalize = text => text.replace(/\s+/g, " ").trim();

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("manabo-analytics-consent-v1", JSON.stringify({ choice: "denied", at: Date.now() })));
  await page.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.fulfill({ body: "" }));
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("every story has its own page with the full text, the reader link and its neighbours", async ({ page }) => {
    const titles = new Set(), descriptions = new Set();
    for (const [index, story] of stories.entries()) {
      await page.goto(`/reading/${story.id}/`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(story.title);
      await expect(page.getByText(`${story.category} · ${story.level}`, { exact: true })).toBeVisible();
      const text = story.versions.map(version => (story.versions.length > 1 ? version.label + "\n" : "") + version.body).join("\n");
      expect(normalize(await page.locator(".story-copy").innerText()), story.id).toBe(normalize(text));
      await expect(page.getByRole("link", { name: "한자를 누르며 읽기" })).toHaveAttribute("href", `/reading/?story=${story.id}`);
      await expect(page.getByRole("link", { name: "← 독해로" })).toHaveAttribute("href", "/reading/");
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `https://kanjimanabo.com/reading/${story.id}/`);
      const pager = page.getByRole("navigation", { name: "이전·다음 독해 글" });
      for (const [rel, other] of [["prev", stories[index - 1]], ["next", stories[index + 1]]]) {
        const link = pager.locator(`a[rel="${rel}"]`);
        if (other) {
          await expect(link).toHaveAttribute("href", `/reading/${other.id}/`);
          await expect(link).toContainText(other.title);
        } else await expect(link).toHaveCount(0);
      }
      titles.add(await page.title());
      descriptions.add(await page.locator('meta[name="description"]').getAttribute("content"));
    }
    expect(titles.size).toBe(stories.length);
    expect(descriptions.size).toBe(stories.length);
  });

  test("the reading page lists every story page", async ({ page }) => {
    await page.goto("/reading/");
    const list = page.getByRole("region", { name: "독해 글 목록" });
    await expect(list).toContainText("마나보의 독해는 한국어 문장 속에 일본어 한자를 섞어 쓴 창작 글입니다. 운영자가 학년·JLPT 범위의 한자를 넣어 직접 썼습니다. 일본어 원문이나 JLPT 실전 지문이 아니므로, 일본어 읽기는 한자 도감의 읽기와 예시 단어에서 확인해 주세요.");
    await expect(list.getByRole("link")).toHaveCount(stories.length);
    for (const story of stories) {
      const link = list.getByRole("link", { name: `${story.level} · ${story.title}`, exact: true });
      await expect(link).toBeVisible();
      await expect(link).toHaveAttribute("href", `/reading/${story.id}/`);
    }
    expect(await page.locator("body").innerText()).not.toContain("자바스크립트를 켜");
  });
});

test("the reader links to the page of the story it shows, and that page opens the same story in the reader", async ({ page }) => {
  const link = page.getByRole("link", { name: "본문 페이지로 보기" });
  await page.goto("/reading/?story=story-12");
  await expect(page.locator("#storyTitle")).toHaveText(stories.find(story => story.id === "story-12").title);
  await expect(link).toHaveAttribute("href", "/reading/story-12/");
  const other = stories.find(story => story.category === "JLPT");
  await page.locator("#jlptStoryLevels button").first().click();
  await expect(page.locator("#storyTitle")).toHaveText(other.title);
  await expect(link).toHaveAttribute("href", `/reading/${other.id}/`);
  await link.click();
  await expect(page).toHaveURL(new RegExp(`/reading/${other.id}/$`));
  await page.getByRole("link", { name: "한자를 누르며 읽기" }).click();
  await expect(page.locator("#storyTitle")).toHaveText(other.title);
  const list = page.getByRole("region", { name: "독해 글 목록" });
  await expect(list).toBeVisible();
  await page.locator("#storyView .story-exit").first().click();
  await expect(page).toHaveURL(/\/learn\/$/);
  await expect(list).toBeHidden();
});
