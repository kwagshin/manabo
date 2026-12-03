import { mkdirSync, appendFileSync, writeFileSync } from "node:fs";
import { readFileSync } from "node:fs";
import { test as base, expect } from "@playwright/test";

const root = new URL("../../../../", import.meta.url);
export const source = name => JSON.parse(readFileSync(new URL(`data/source/${name}.json`, root), "utf8"));
export const published = path => JSON.parse(readFileSync(new URL(`public/data/${path}`, root), "utf8"));
export const countLabel = n => n.toLocaleString("ko-KR") + "자";

// Only 127.0.0.1 is the app. Analytics, ads and web fonts are third parties outside it.
export const test = base.extend({
  page: async ({ page, context }, use) => {
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await context.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
    await use(page);
    expect(errors, "uncaught page errors").toEqual([]);
  },
});
export { expect };

// Each journey writes numbered screenshots, ARIA snapshots and a journal of action → observed result.
export function evidence(page, feature) {
  const dir = `${process.env.MANABO_EVIDENCE}/${feature}`;
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/journal.md`, `# ${feature}\n\nbase ${process.env.MANABO_URL}\n\n`);
  let n = 0;
  return async (action, observed) => {
    const name = String(++n).padStart(2, "0") + "-" + action.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 40);
    await page.screenshot({ path: `${dir}/${name}.png` });
    writeFileSync(`${dir}/${name}.aria.yml`, await page.locator("body").ariaSnapshot());
    appendFileSync(`${dir}/journal.md`, `- ${name}\n  - url: ${decodeURI(page.url())}\n  - action: ${action}\n  - observed: ${observed}\n`);
  };
}

// The real first-visit path: the analytics banner asks once, and the user refuses.
export async function refuseAnalytics(page) {
  const banner = page.getByRole("region", { name: "방문 분석 선택" });
  await banner.getByRole("button", { name: "거부", exact: true }).click();
  await expect(banner).toBeHidden();
}
