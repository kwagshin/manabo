import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("homepage renders and its controls work without waiting for the reading font", async ({ page }) => {
  let releaseFont;
  const fontGate = new Promise(resolve => { releaseFont = resolve; });
  const fontRequests = [];
  await page.route("https://fonts.googleapis.com/**", async route => {
    fontRequests.push(route.request().url());
    await fontGate;
    await route.fulfill({ contentType: "text/css", body: "" });
  });
  try {
    // A stalled optional font must not stop the parser before the body or delay controls.
    await page.goto("/", { waitUntil: "domcontentloaded", timeout: 10000 });
    await expect(page.getByRole("heading", { level: 1 })).toContainText("마나보 학습 방법");
    await expect(page.locator(".analytics-banner")).toBeVisible();
    await page.getByRole("button", { name: "다크모드로 전환" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(fontRequests).toEqual([]);
    expect(await page.locator("main").evaluate(el => getComputedStyle(el).fontFamily)).not.toContain("Nanum Myeongjo");
    await expect(page.getByRole("button", { name: "라이트모드로 전환" })).toBeFocused();
    await page.getByRole("link", { name: "한자 도감 열기", exact: true }).click();
    await expect(page).toHaveURL(/\/kanji\/$/);
    await expect(page.locator("[data-directory-grid] a").first()).toBeVisible();
  } finally {
    releaseFont();
  }
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the home page introduces the site with counts taken from the source data", async ({ page }) => {
    const read = async name => JSON.parse(await readFile(new URL(`../../data/source/${name}.json`, import.meta.url), "utf8"));
    const kanji = await read("kanji");
    const number = value => value.toLocaleString("ko-KR");
    const ministry = number(kanji.filter(row => Number.isFinite(Number(row["문부성"])) && row["문부성"] !== "").length);
    const references = number(kanji.filter(row => row["학년"] === "참고").length);
    const stories = number((await read("stories")).length);
    await page.goto("/");
    const section = page.getByRole("region", { name: "마나보는 이런 곳이에요" });
    await expect(section).toContainText(`회원가입 없이 일본 상용한자 ${ministry}자와 글자의 짜임을 이해하는 데 쓰이는 참고 항목 ${references}개를 살펴볼 수 있습니다.`);
    await expect(section).toContainText(`암기 풀이와 독해 ${stories}편은 운영자 곽신이 직접 썼고,`);
    await expect(section).not.toContainText("{{");
    await expect(section.getByRole("link", { name: "사이트 소개 더 보기" })).toHaveAttribute("href", "/about/");
  });
});
