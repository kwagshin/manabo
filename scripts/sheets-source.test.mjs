import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { readAuthenticatedSheets, sheetValuesToPayload } from "./sheets-source.mjs";

const headers = ["이미지 번호","암기순","문부성","한자","훈, 음","훈","음","학년","등급","획","획순","마나보 제안 연관 한자","풀이","수정 내용","이미지(TCG)","이미지(ML)","획(인쇄용)","획(모션)","획(g2)", "영상","음, 훈","예시 단어"];
const stories = [
  [...Array(9).fill("JLPT"), ...Array(10).fill("학년 별")],
  Array.from({ length: 19 }, (_, i) => `level ${i}`),
  Array.from({ length: 19 }, (_, i) => `title ${i}`),
  Array.from({ length: 19 }, (_, i) => ` body ${i} \n`),
];
test("authenticated sheet mapping preserves data types and matches the published story shape", () => {
  const payload = sheetValuesToPayload([headers, [1, 2, 3, "木", " 나무 목 "]], stories);
  assert.equal(payload.kanji[0]["암기순"], 2);
  assert.equal(payload.kanji[0]["한자"], "木");
  assert.equal(payload.kanji[0]["훈, 음"], " 나무 목 ");
  assert.equal(payload.kanji[0]["이미지(ML)"], "");
  assert.deepEqual(payload.stories[9], { id: "story-10", category: "학년별", level: "level 9", title: "title 9", versions: [{ label: "V1", body: "body 9" }] });
});
test("changed source structures fail instead of silently dropping data", () => {
  assert.throws(() => sheetValuesToPayload([headers.slice(1)], stories), /열 구조/);
  assert.throws(() => sheetValuesToPayload([headers], [...stories, ["추가 데이터"]]), /새 행/);
  assert.throws(() => sheetValuesToPayload([headers], stories.map(row => row.slice(0, 18))), /열 구조/);
});

test("word conversion reads only the kanji sheet and keeps physical row numbers", async () => {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 1024 });
  const credentials = JSON.stringify({ client_email: "test@example.invalid", private_key: privateKey.export({ type: "pkcs8", format: "pem" }) });
  const request = async url => {
    const endpoint = new URL(url);
    if (endpoint.pathname === "/token") return Response.json({ access_token: "local-test-only" });
    if (endpoint.pathname.endsWith("batchGet")) {
      assert.deepEqual(endpoint.searchParams.getAll("ranges"), ["'한자: 도감 DB'!A1:V3"]);
      return Response.json({ valueRanges: [{ values: [headers, [], [1, 2, 3, "学"]] }] });
    }
    return Response.json({ sheets: [{ properties: { title: "한자: 도감 DB", gridProperties: { rowCount: 3, columnCount: 23 } } }] });
  };
  const result = await readAuthenticatedSheets({ credentials, spreadsheetId: "fixture", request, kanjiOnly: true });
  assert.equal(result.kanji[0]._row, 3);
  assert.equal(result.kanji[0]["한자"], "学");
  assert.equal(result.stories, undefined);
});

const { privateKey: retryKey } = generateKeyPairSync("rsa", { modulusLength: 1024 });
const retryCredentials = JSON.stringify({ client_email: "retry@example.invalid", private_key: retryKey.export({ type: "pkcs8", format: "pem" }) });
function retryFixture(override) {
  const counts = { token: 0, metadata: 0, values: 0 };
  const waits = [];
  const signals = [];
  const request = async (url, options) => {
    const path = new URL(url).pathname;
    const stage = path === "/token" ? "token" : path.endsWith("batchGet") ? "values" : "metadata";
    counts[stage]++;
    signals.push(options.signal);
    const replacement = override(stage, counts[stage]);
    if (replacement !== undefined) return replacement;
    if (stage === "token") return Response.json({ access_token: "local-test-only" });
    if (stage === "metadata") return Response.json({ sheets: [{ properties: { title: "한자: 도감 DB", gridProperties: { rowCount: 2, columnCount: 23 } } }] });
    return Response.json({ valueRanges: [{ values: [headers, [1, 2, 3, "学"]] }] });
  };
  return { counts, waits, signals, run: () => readAuthenticatedSheets({ credentials: retryCredentials, spreadsheetId: "fixture", kanjiOnly: true, request, wait: async ms => { waits.push(ms); } }) };
}

for (const stage of ["metadata", "values"]) {
  for (const status of [429, 500, 502, 503, 504]) {
    test(`${stage} retries HTTP ${status} and preserves the successful result`, async () => {
      const fixture = retryFixture((current, attempt) => current === stage && attempt === 1 ? Response.json({}, { status }) : undefined);
      const result = await fixture.run();
      assert.equal(result.kanji[0]["한자"], "学");
      assert.equal(fixture.counts[stage], 2);
      assert.equal(fixture.counts.token, 1);
      assert.deepEqual(fixture.waits, [1000]);
      assert.equal(new Set(fixture.signals).size, fixture.signals.length);
    });
  }
  test(`${stage} stops after four transient HTTP failures with the original error`, async () => {
    const fixture = retryFixture(current => current === stage ? Response.json({ error: { status: "UNAVAILABLE" } }, { status: 503 }) : undefined);
    await assert.rejects(fixture.run, stage === "metadata" ? /메타데이터 읽기 실패: HTTP 503, UNAVAILABLE/ : /Sheets 읽기 실패: HTTP 503/);
    assert.equal(fixture.counts[stage], 4);
    assert.deepEqual(fixture.waits, [1000, 2000, 4000]);
  });
  test(`${stage} retries transient fetch failures but stops at the bound`, async () => {
    const failure = new TypeError("fetch failed", { cause: { code: "ECONNRESET" } });
    const fixture = retryFixture(current => { if (current === stage) throw failure; });
    await assert.rejects(fixture.run, error => error === failure);
    assert.equal(fixture.counts[stage], 4);
    assert.deepEqual(fixture.waits, [1000, 2000, 4000]);
  });
  for (const status of [400, 401, 403, 404]) {
    test(`${stage} does not retry HTTP ${status}`, async () => {
      const fixture = retryFixture(current => current === stage ? Response.json({}, { status }) : undefined);
      await assert.rejects(fixture.run, new RegExp(`HTTP ${status}`));
      assert.equal(fixture.counts[stage], 1);
      assert.deepEqual(fixture.waits, []);
    });
  }
}

test("temporary network failures and timeouts recover", async () => {
  for (const failure of [new TypeError("fetch failed"), new DOMException("timeout", "TimeoutError"), Object.assign(new Error("temporary DNS"), { code: "EAI_AGAIN" })]) {
    const fixture = retryFixture((stage, attempt) => { if (stage === "values" && attempt === 1) throw failure; });
    assert.equal((await fixture.run()).kanji[0]["한자"], "学");
    assert.deepEqual(fixture.waits, [1000]);
  }
});

test("authentication, programming errors, and response validation are not retried", async () => {
  const scenarios = [
    (stage) => stage === "token" ? Response.json({}, { status: 503 }) : undefined,
    (stage) => { if (stage === "token") throw new TypeError("fetch failed"); },
    (stage) => { if (stage === "metadata") throw new TypeError("Invalid URL"); },
    (stage) => stage === "metadata" ? Response.json({ sheets: [] }) : undefined,
    (stage) => stage === "values" ? Response.json({ valueRanges: [] }) : undefined,
    (stage) => stage === "values" ? Response.json({ valueRanges: [{ values: [["changed headers"]] }] }) : undefined,
    (stage) => stage === "values" ? new Response("invalid json") : undefined,
  ];
  for (const scenario of scenarios) {
    const fixture = retryFixture(scenario);
    await assert.rejects(fixture.run);
    assert.deepEqual(fixture.waits, []);
    assert.ok(Object.values(fixture.counts).every(count => count <= 1));
  }
});
