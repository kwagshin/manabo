import { test, expect, source, countLabel, evidence, refuseAnalytics } from "./support.js";

const rows = source("kanji");
const ministry = rows.filter(row => Number(row.문부성) > 0);
const tree = rows.find(row => row.한자 === "木");
const treeMatches = rows.filter(row => [row.한자, row["훈, 음"], row.훈, row.음].join(" ").includes("나무"));

test("search the directory, open 木, return with the query kept, empty and reset states", async ({ page }) => {
  const shot = evidence(page, "kanji-directory");
  const count = page.locator("[data-directory-count]");
  const query = page.locator("#directory-q");

  await page.goto("/");
  await refuseAnalytics(page);
  await page.getByRole("link", { name: "한자 도감 열기" }).click();
  await expect(page).toHaveURL(/\/kanji\/$/);
  await expect(count).toHaveText(countLabel(ministry.length));
  await shot("홈에서 한자 도감 열기", `/kanji/ 목록, 개수 ${countLabel(ministry.length)}`);

  await query.fill("나무");
  await expect(count).toHaveText(countLabel(treeMatches.length));
  const result = page.locator("[data-directory-grid]").getByRole("link", { name: "木 " + tree["훈, 음"], exact: true });
  await expect(result).toBeVisible();
  expect(new URL(page.url()).searchParams.get("q")).toBe("나무");
  await shot("검색어 나무 입력", `개수 ${countLabel(treeMatches.length)}, 木 결과 보임, URL q=나무`);

  await result.click();
  const entry = page.locator("[data-entry-kanji]");
  await expect(entry).toHaveAttribute("data-entry-kanji", "木");
  await expect(entry.locator("h1")).toContainText(tree["훈, 음"]);
  for (const name of ["일본어 읽기", "예시 단어"]) await expect(entry.getByRole("heading", { name })).toBeVisible();
  await shot("木 결과 열기", `상세 /kanji/木/, 제목에 ${tree["훈, 음"]}, 읽기·예시 단어 절`);

  await page.locator("[data-entry-catalog]").click();
  await expect(query).toHaveValue("나무");
  await expect(count).toHaveText(countLabel(treeMatches.length));
  await page.reload();
  await expect(query).toHaveValue("나무");
  await expect(count).toHaveText(countLabel(treeMatches.length));
  await shot("도감으로 돌아와 새로고침", "검색어 나무와 결과 개수가 새로고침 뒤에도 유지");

  await query.fill("검색결과없음");
  await expect(count).toHaveText("0자");
  await expect(page.locator("[data-directory-message]")).toContainText("조건에 맞는 한자가 없습니다.");
  await shot("없는 검색어 입력", "0자, 빈 결과 안내 문구");

  await page.locator("[data-directory-reset]").click();
  await expect(query).toHaveValue("");
  await expect(count).toHaveText(countLabel(ministry.length));
  expect(new URL(page.url()).searchParams.has("q")).toBe(false);
  await shot("초기화", `검색어 비움, 개수 ${countLabel(ministry.length)}, URL에서 q 제거`);
});
