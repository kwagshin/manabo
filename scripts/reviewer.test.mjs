import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import worker, { deadline } from "../reviewer-worker.mjs";

test("review pass expires at midnight after Jan 22 JST and can be revoked earlier", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-01-22T23:59:59+09:00") });
  const origin = "https://example.org";
  const code = "review-test";
  const env = { MANABO_REVIEW_PASS: createHash("sha256").update(code).digest("hex") + "." + "a".repeat(64) };
  const post = value => worker.fetch(new Request(origin + "/api/reviewer", {
    method:"POST", headers:{ origin, "content-type":"application/json" }, body: JSON.stringify({code:value})
  }), env);
  assert.equal((await post("review-xxxx")).status, 403);
  const result = await post(code);
  assert.equal(result.status, 200);
  const header = result.headers.get("set-cookie");
  assert.match(header, /HttpOnly/);
  const get = config => worker.fetch(new Request(origin + "/api/reviewer", { headers:{ cookie:header.split(";")[0] } }), config);
  assert.equal((await get(env)).status, 200);
  assert.equal((await get({MANABO_REVIEW_PASS:"disabled"})).status, 403);
  t.mock.timers.tick(1000);
  assert.equal(Date.now(), deadline);
  assert.equal((await get(env)).status, 403);
  assert.equal((await post(code)).status, 403);
});
