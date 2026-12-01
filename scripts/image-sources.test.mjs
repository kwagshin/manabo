import test from "node:test";
import assert from "node:assert/strict";
import { driveFileId, mediaSourceId } from "../src/image-sources.js";

const id = "abc_123-XYZ";
test("the build can read file identity from known Drive sharing URLs", () => {
  for (const source of [
    `https://drive.google.com/file/d/${id}/view?usp=sharing`,
    `https://drive.google.com/d/${id}`,
    `https://drive.google.com/uc?export=view&id=${id}`,
    `https://drive.google.com/thumbnail?id=${id}&sz=w400`,
    `https://drive.google.com/open?id=${id}`,
    "https://drive.google.com/file/d/abc%5F123-XYZ/view",
  ]) assert.equal(driveFileId(source), id, source);
});

test("ordinary image URLs with id queries or d paths have no Drive identity", () => {
  for (const source of [
    "https://images.example.com/picture?id=photo123&width=500",
    "https://images.example.com/d/photo123.png",
    "https://images.example.com/file/d/photo123/view",
    "https://drive.google.com.example.com/file/d/photo123/view",
    "https://drive.google.com@images.example.com/file/d/photo123/view",
    "/images/d/photo123.png?id=another",
  ]) assert.equal(driveFileId(source), "", source);
});

test("malformed identifiers do not produce a source ID", () => {
  for (const source of [
    "https://drive.google.com/file/d/%E0%A4%A/view",
    "https://drive.google.com/open?id=%E0%A4%A",
    "https://drive.google.com/file/d/abc%2Fdef/view",
    "https://drive.google.com/uc?id=",
    "https://[invalid",
  ]) {
    assert.equal(driveFileId(source), "");
  }
});

test("the build resolves opaque media references without an original URL", () => {
  const hash = "a".repeat(64);
  assert.equal(mediaSourceId("media-ref:" + hash), hash);
  assert.equal(mediaSourceId(null), "");
  assert.equal(mediaSourceId("media-ref:short"), "");
});
