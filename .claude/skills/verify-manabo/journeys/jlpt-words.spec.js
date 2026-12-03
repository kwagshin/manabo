import { test, expect, published, evidence, refuseAnalytics } from "./support.js";

const size = level => published(`jlpt-words/${level}.json`).length;
const words = n => n.toLocaleString("ko-KR") + "단어";
const both = size("N5") + size("N4");

const setting = (page, name, value) => page.locator(`#vocab-settings label:has(input[name="${name}"][value="${value}"])`);

test("open the words quiz, add N4 and 10 questions, keep them across reload, answer one question", async ({ page }) => {
  const shot = evidence(page, "jlpt-words");
  const summary = page.locator("#vocab-summary");
  await page.goto("/learn/");
  await refuseAnalytics(page);
  await page.locator(".quiz-shelf").getByRole("link", { name: "단어", exact: true }).click();
  await expect(page).toHaveURL(/\/learn\/words\/$/);
  await expect(summary).toHaveText(`${words(size("N5"))} 중 20문제`);
  await shot("학습 메뉴에서 단어 열기", `기본 설정 N5 읽기 20문제, ${words(size("N5"))} 중 20문제`);

  await setting(page, "level", "N4").click();
  await setting(page, "count", "10").click();
  await expect(summary).toHaveText(`${words(both)} 중 10문제`);
  await page.reload();
  for (const level of ["N5", "N4"]) await expect(setting(page, "level", level).locator("input")).toBeChecked();
  await expect(setting(page, "count", "10").locator("input")).toBeChecked();
  await expect(summary).toHaveText(`${words(both)} 중 10문제`);
  await shot("N4 추가·10문제로 바꾸고 새로고침", `N5+N4 선택과 10문제가 새로고침 뒤에도 유지, ${words(both)} 중 10문제`);

  await page.locator("#vocab-start").click();
  await expect(page.locator("#exam-counter")).toHaveText("1/10");
  await shot("시작하기", "1/10 문제 화면");

  await page.locator(".exam-answer").first().click();
  await page.locator("#exam-submit").click();
  await expect(page.locator("#exam-feedback")).toBeVisible();
  await shot("첫 보기 골라 제출", `피드백 "${(await page.locator("#exam-feedback").innerText()).replace(/\s+/g, " ")}"`);
});
