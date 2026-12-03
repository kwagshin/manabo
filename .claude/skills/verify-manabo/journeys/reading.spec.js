import { test, expect, source, evidence, refuseAnalytics } from "./support.js";

const stories = source("stories");

test("start reading from the hub, pick another story, open an in-text kanji and come back", async ({ page }) => {
  const shot = evidence(page, "reading");
  await page.goto("/learn/");
  await refuseAnalytics(page);
  await page.locator("#choose-reading").click();
  await expect(page).toHaveURL(/\/reading\/$/);
  await expect(page.locator("#storyTitle")).toHaveText(stories[0].title);
  await shot("학습 메뉴에서 독해 시작", `첫 이야기 ${stories[0].title}`);

  const level = page.locator("#jlptStoryLevels button").nth(1);
  await level.click();
  await expect(level).toHaveAttribute("aria-current", "true");
  const title = (await page.locator("#storyTitle").innerText()).trim();
  const story = stories.find(item => item.title === title);
  expect(story, `제목 ${title} 이 stories.json에 있음`).toBeTruthy();
  await expect(page).toHaveURL(new RegExp(`story=${story.id}`));
  await shot("두 번째 급수 이야기 선택", `${story.id} ${title}, URL story=${story.id}`);

  const word = page.locator("#storyCopy .kanji-link").first();
  const glyph = (await word.textContent()).trim();
  await word.click();
  await expect(page.locator("#popoverGlyph")).toHaveText(glyph);
  await shot("본문 한자 누르기", `간단 정보 팝오버 ${glyph}`);

  await page.locator("#popoverGo").click();
  await expect(page.locator("[data-entry-kanji]")).toHaveAttribute("data-entry-kanji", glyph);
  await shot("자세히 보기", `상세 /kanji/${glyph}/`);

  await page.goBack();
  await expect(page.locator("#storyTitle")).toHaveText(title);
  await page.reload();
  await expect(page.locator("#storyTitle")).toHaveText(title);
  await shot("뒤로 가기 후 새로고침", `같은 이야기 ${title} 유지`);
});
