import { test, expect, source, evidence, refuseAnalytics } from "./support.js";

const fish = source("kanji").find(row => row.한자 === "魚");

test("open Starpath from the study menu, find 魚 with star search, follow a neighbour, read its card", async ({ page }) => {
  const shot = evidence(page, "starpath");
  await page.goto("/learn/");
  await refuseAnalytics(page);
  await page.getByRole("link", { name: "한자 별길", exact: true }).click();
  await expect(page).toHaveURL(/\/learn\/game\/$/);
  await expect(page.locator("#map .cur")).toHaveAttribute("data-k", "門");
  await shot("학습 메뉴에서 한자 별길 열기", "/learn/game/, 현재 별 門");

  await page.locator("#star-query").fill("魚");
  const option = page.getByRole("listbox", { name: "찾은 별" }).getByRole("option").filter({ hasText: "魚" }).first();
  await expect(option).toBeVisible();
  await shot("별 찾기에 魚 입력", `후보 목록에 魚 (${await option.innerText()})`);
  await option.click();
  await expect(page.locator("#map .cur")).toHaveAttribute("data-k", "魚");
  for (const part of ["⺈", "田", "灬"]) await expect(page.locator(`#map .part[data-k="${part}"]`)).toBeVisible();
  await shot("魚 선택", "현재 별 魚, 조각 ⺈ 田 灬 표시");

  const neighbour = page.locator("#map .rel").first();
  const next = await neighbour.getAttribute("data-k");
  await neighbour.click();
  await expect(page.locator("#map .cur")).toHaveAttribute("data-k", next);
  await shot("이웃 별 따라가기", `현재 별 ${next}`);

  await page.goBack();
  await expect(page.locator("#map .cur")).toHaveAttribute("data-k", "魚");
  await page.locator('#map .cur[data-k="魚"]').click();
  await expect(page.locator("#explanation")).toHaveText(fish.풀이);
  await shot("뒤로 가서 魚 카드 열기", "브라우저 뒤로 가기로 魚 복귀, 카드 풀이가 원본 풀이와 일치");
});
