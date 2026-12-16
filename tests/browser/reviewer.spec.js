import { test, expect } from "@playwright/test";
import { accessKey } from "../../src/access-code.js";
import { testAccessCode, testAccessHash } from "../admission-fixture.js";

const reviewerCookie = "manabo-review";
const origin = "http://127.0.0.1:4173";
const expiresAt = () => Date.now() + 60 * 60 * 1000;

async function prepare(page) {
  await page.addInitScript(() => {
    localStorage.setItem("manabo-analytics-consent-v1", JSON.stringify({ choice: "denied", at: Date.now() }));
  });
  await page.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1"
    ? route.continue() : route.abort());
}

async function marker(context) {
  return (await context.cookies(origin)).find(cookie => cookie.name === reviewerCookie)?.value;
}

async function expectNoBuyerRecord(page, context) {
  expect(await page.evaluate(key => localStorage.getItem(key), accessKey)).toBeNull();
  expect((await context.cookies(origin)).some(cookie => cookie.name === accessKey)).toBe(false);
}

async function addReviewerMarker(context) {
  await context.addCookies([{ name: reviewerCookie, value: "1", url: origin }]);
}

test.describe("temporary reviewer admission", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test.beforeEach(async ({ page }) => prepare(page));

  test("the public home admits a reviewer through the existing form without buyer storage", async ({ page, context }) => {
    const methods = [];
    await page.route("**/api/reviewer", async route => {
      const request = route.request();
      methods.push(request.method());
      if (request.method() === "POST") {
        expect(request.postDataJSON().code.toLowerCase()).toBe("review-test");
      }
      // No Set-Cookie header: the nonsecret marker must be set by the client.
      await route.fulfill({ json: { expiresAt: expiresAt() } });
    });
    await page.goto("/?next=" + encodeURIComponent("/learn/"));
    await page.locator("#access-code").fill("review-TEST");
    await page.getByRole("button", { name: "입장하기", exact: true }).click();
    await expect(page).toHaveURL("/learn/");
    await expect(page.locator("#gameView")).toBeVisible();
    expect(methods).toContain("POST");
    await expect.poll(() => marker(context)).toBe("1");
    await expectNoBuyerRecord(page, context);
  });

  test("a reviewer marker is verified by GET before opening a learning page", async ({ page, context }) => {
    await addReviewerMarker(context);
    let checks = 0;
    await page.route("**/api/reviewer", async route => {
      expect(route.request().method()).toBe("GET");
      checks++;
      await route.fulfill({ json: { expiresAt: expiresAt() } });
    });
    await page.goto("/learn/");
    await expect.poll(() => checks).toBeGreaterThan(0);
    await expect(page).toHaveURL("/learn/");
    await expect(page.locator("#gameView")).toBeVisible();
    await expectNoBuyerRecord(page, context);
  });

  test("an open reviewer page locks at the server deadline without navigation", async ({ page, context }) => {
    await addReviewerMarker(context);
    const deadline = Date.now() + 2500;
    await page.route("**/api/reviewer", route => route.fulfill({ json: { expiresAt: deadline, now: Date.now() } }));
    await page.goto("/learn/");
    await expect(page.locator("#gameView")).toBeVisible();
    await expect(page).toHaveURL("/?next=%2Flearn%2F");
    await expect.poll(() => marker(context)).toBeUndefined();
  });

  for (const event of ["focus", "visibilitychange"]) {
    test(`an invalid reviewer session is cleared on ${event} and preserves the return URL`, async ({ page, context }) => {
      await addReviewerMarker(context);
      let valid = true, checks = 0;
      await page.route("**/api/reviewer", async route => {
        expect(route.request().method()).toBe("GET");
        checks++;
        await route.fulfill(valid
          ? { json: { expiresAt: expiresAt() } }
          : { status: 403, json: { error: "expired" } });
      });
      const target = "/learn/?from=review#practice";
      await page.goto(target);
      await expect.poll(() => checks).toBeGreaterThan(0);
      await expect(page.locator("#gameView")).toBeVisible();
      valid = false;
      const initialChecks = checks;
      await page.evaluate(eventName => {
        if (eventName === "focus") window.dispatchEvent(new Event("focus"));
        else document.dispatchEvent(new Event("visibilitychange"));
      }, event);
      await expect.poll(() => checks).toBeGreaterThan(initialChecks);
      await expect(page).toHaveURL("/?next=" + encodeURIComponent(target));
      await expect(page.locator("#access-code")).toBeVisible();
      await expect.poll(() => marker(context)).toBeUndefined();
      await expectNoBuyerRecord(page, context);
    });
  }

  test("purchaser code entry retains permanent admission without calling the reviewer API", async ({ page, context }) => {
    const reviewerRequests = [];
    await page.route("**/api/reviewer", route => {
      reviewerRequests.push(route.request().method());
      return route.fulfill({ status: 403, json: { error: "invalid" } });
    });
    await page.goto("/?next=" + encodeURIComponent("/learn/"));
    await page.locator("#access-code").fill(testAccessCode);
    await page.getByRole("button", { name: "입장하기", exact: true }).click();
    await expect(page).toHaveURL("/learn/");
    await expect(page.locator("#gameView")).toBeVisible();
    expect(await page.evaluate(key => localStorage.getItem(key), accessKey)).toBe(testAccessHash);
    await page.reload();
    await expect(page.locator("#gameView")).toBeVisible();
    expect(reviewerRequests).toEqual([]);
    expect(await marker(context)).toBeUndefined();
  });
});

for (const buyerStorage of ["localStorage", "cookie"]) {
  test(`a purchaser using ${buyerStorage} keeps access with an invalid reviewer marker`, async ({ page, context }) => {
    await prepare(page);
    if (buyerStorage === "cookie") {
      // The suite's default state uses buyer localStorage; exercise its cookie fallback too.
      await page.addInitScript(key => localStorage.removeItem(key), accessKey);
      await context.addCookies([{ name: accessKey, value: testAccessHash, url: origin }]);
    }
    await addReviewerMarker(context);
    await page.route("**/api/reviewer", route => route.fulfill({ status: 403, json: { error: "expired" } }));
    await page.goto("/learn/");
    await expect(page.locator("#gameView")).toBeVisible();
    await page.evaluate(() => {
      window.dispatchEvent(new Event("focus"));
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.reload();
    await expect(page).toHaveURL("/learn/");
    await expect(page.locator("#gameView")).toBeVisible();
    if (buyerStorage === "localStorage") {
      expect(await page.evaluate(key => localStorage.getItem(key), accessKey)).toBe(testAccessHash);
    } else {
      expect((await context.cookies(origin)).find(cookie => cookie.name === accessKey)?.value).toBe(testAccessHash);
    }
  });
}
