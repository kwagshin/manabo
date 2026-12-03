import { test, expect, published, evidence, refuseAnalytics } from "./support.js";

const pool = published("study-kanji.json");
const meaningOf = glyph => pool.find(row => row.한자 === glyph)["훈, 음"].trim();

test("a grade 1 quiz of 10, one deliberate miss, result and retry of the miss", async ({ page }) => {
  const shot = evidence(page, "choice-quiz");
  await page.goto("/learn/");
  await refuseAnalytics(page);
  await page.locator("#choose-choice").click();
  await expect(page).toHaveURL(/\/learn\/choice\/$/);
  await expect(page.locator("#learningStatus")).toBeHidden();
  await page.locator('#gameGrade label:has(input[value="초등학교 1학년"])').click();
  await expect(page.locator('#gameCount input[value="10"]')).toBeChecked();
  await expect(page.locator("#gameStart")).toBeEnabled();
  await shot("사지선다 설정", `초등학교 1학년, 10문제, 요약: ${await page.locator("#gameScopeSummary").innerText()}`);

  await page.locator("#gameStart").click();
  let missed;
  for (let i = 0; i < 10; i++) {
    await expect(page.locator("#gameProgress")).toHaveText(`${i + 1} / 10`);
    const glyph = (await page.locator("#gameGlyph").innerText()).trim();
    const meaning = meaningOf(glyph);
    const answers = await page.locator(".game-choice .answer-text").allTextContents();
    const correct = answers.indexOf(meaning);
    expect(correct, `${glyph} 정답 ${meaning} 이 보기 ${answers} 안에 있음`).toBeGreaterThanOrEqual(0);
    const pick = i === 0 ? (correct + 1) % 4 : correct;
    if (i === 0) missed = glyph;
    await page.locator(".game-choice").nth(pick).click();
    await page.locator("#gameNext").click();
    await expect(page.locator("#gameFeedbackText")).toHaveText((i ? "정답 · " : "오답 · 정답은 ") + (correct + 1) + "번 " + meaning);
    if (i < 2) await shot(`${i + 1}번 문제 제출`, `${glyph}: ${i ? "정답" : "일부러 오답"} 피드백 "${await page.locator("#gameFeedbackText").innerText()}"`);
    await page.locator("#gameNext").click();
  }

  await expect(page.locator("#gameResultScore")).toHaveText("9 / 10");
  await expect(page.locator("#gameResultPercent")).toHaveText("90%");
  await expect(page.locator("#gameMistakeCount")).toHaveText("1");
  await expect(page.getByRole("button", { name: missed + " 간단 정보 보기", exact: true })).toBeVisible();
  await shot("결과 화면", `9 / 10, 90%, 틀린 한자 1개 (${missed})`);

  await page.locator("#gameRetryMissed").click();
  await expect(page.locator("#gameProgress")).toHaveText("1 / 1");
  await expect(page.locator("#gameGlyph")).toHaveText(missed);
  await shot("오답만 다시 풀기", `1 / 1, 문제 한자 ${missed}`);
});
