import test from "node:test";
import assert from "node:assert/strict";
import { quizImageKey, quizImagePath } from "../src/quiz-image.js";

const first = `/media/image1/${"a".repeat(64)}.webp`;
const second = `/media/image1/${"b".repeat(64)}.webp`;

test("quiz image buckets are bounded, support supplementary glyphs and reject invalid glyphs", () => {
  assert.equal(quizImageKey(" 𠮷 "), "20bb7");
  assert.equal(quizImagePath("𠮷"), "/data/quiz-image/37.json");
  assert.equal(quizImagePath("共"), quizImagePath("儱"));
  for (const glyph of [undefined, null, "", " ", "共森"]) {
    assert.equal(quizImageKey(glyph), "");
    assert.equal(quizImagePath(glyph), "");
  }
  const paths = new Set(Array.from({ length: 1024 }, (_, i) => quizImagePath(String.fromCodePoint(0x4e00 + i))));
  assert.equal(paths.size, 64);
});

test("quiz images share an in-flight bucket and reuse it without fetching original addresses", async t => {
  const { quizImageCandidates } = await import("../src/quiz-image.js?test=shared-bucket");
  let finish;
  const requested = [];
  t.mock.method(globalThis, "fetch", path => {
    requested.push(path);
    return new Promise(resolve => { finish = resolve; });
  });
  const shared = [quizImageCandidates({ 한자: "共" }), quizImageCandidates({ 한자: "儱" })];
  assert.deepEqual(requested, [quizImagePath("共")]);
  finish({ ok: true, json: async () => ({ "5171": first, "5131": second, "51b1": null }) });
  assert.deepEqual(await Promise.all(shared), [[first], [second]]);
  assert.deepEqual(await quizImageCandidates({ 한자: "共" }), [first]);
  assert.deepEqual(await quizImageCandidates({ 한자: "冱" }), []);
  assert.deepEqual(await quizImageCandidates({ 한자: "倱" }), []);
  assert.equal(requested.length, 1);
});

test("quiz image lookup failures and unsafe bucket entries retry with a glyph fallback", async t => {
  const { quizImageCandidates } = await import("../src/quiz-image.js?test=retry");
  const replies = [
    () => { throw Error("offline"); },
    () => ({ ok: false }),
    () => ({ ok: true, json: async () => { throw Error("invalid json"); } }),
    () => ({ ok: true, json: async () => null }),
    () => ({ ok: true, json: async () => [first] }),
    () => ({ ok: true, json: async () => ({ "5171": "https://drive.google.com/file/d/original/view" }) }),
    () => ({ ok: true, json: async () => ({ "5171": first }) }),
  ];
  let requests = 0;
  t.mock.method(globalThis, "fetch", async () => replies[requests++]());
  for (let i = 0; i < replies.length - 1; i++) {
    assert.deepEqual(await quizImageCandidates({ 한자: "共" }), []);
  }
  assert.deepEqual(await quizImageCandidates({ 한자: "共" }), [first]);
  assert.equal(requests, replies.length);
  assert.deepEqual(await quizImageCandidates({ 한자: "共森" }), []);
  assert.equal(requests, replies.length);
});
