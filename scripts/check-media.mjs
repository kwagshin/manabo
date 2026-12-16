import { readFile, readdir, stat, rm } from "node:fs/promises";
import { resolve, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { assetPath, collectSources, verifiedAsset } from "./media-core.mjs";

// Public data consists only of the products used by the dictionary and study pages.
const publicData = [
  /^data\/(?:review|kanji-index|kana-search|study-kanji|stories)\.json$/,
  /^data\/kanji-detail\/[a-f0-9]{64}\/\d+\.json$/,
  /^data\/(?:quiz-image|starpath)\/[a-f0-9]{1,6}\.json$/,
  /^data\/starpath\/search\.json$/,
  /^data\/jlpt-words\/(?:N[1-5]|counts|spelling)\.json$/,
];
const originalReference = /media-ref:[a-f0-9]{64}|"sourceMd5"|(?:drive\.google\.com\/(?:file\/d\/|drive\/folders\/|thumbnail\?id=|open\?id=)|lh3\.googleusercontent\.com\/d\/)[\w-]{16,}/;
// Only the homepage may link to this public sample. Keep checking every other Drive reference.
const sampleHref = 'href="https://drive.google.com/file/d/16mbLpf9oOaxMjWtdHry1Ll2Q3TNV3Nnv/view?usp=sharing"';

async function checkPublicFile(root, path) {
  const name = relative(root, path);
  if (name.startsWith("data/") && !publicData.some(pattern => pattern.test(name)))
    throw Error("배포 대상에 없는 데이터 파일: " + name);
  if (/\.(?:ai|psd|indd|indb|pdf|zip|csv|xlsx?)$/i.test(name))
    throw Error("원본 또는 전체 자료를 배포할 수 없습니다: " + name);
  if (!/\.(?:js|html|json|svg|xml|css|txt)$/.test(name) || name.startsWith("media/")) return;
  const contents = await readFile(path, "utf8");
  const checked = name === "index.html" ? contents.replace(sampleHref, "") : contents;
  if (originalReference.test(checked)) throw Error("원본 정보가 포함된 배포 파일: " + name);
  if (name === "learn/game/index.html" && !contents.includes("const offline = null;"))
    throw Error("별길 전체 데이터가 웹용 파일에 들어 있습니다.");
}

export async function checkMedia(directory = resolve("dist")) {
  const published = directory === resolve("dist");
  const catalog = JSON.parse(await readFile(new URL("../data/source/media.json", import.meta.url), "utf8"));
  if (catalog.schema !== 1) throw new Error("미디어 카탈로그 버전 오류");
  const rows = JSON.parse(await readFile(new URL("../data/source/kanji.json", import.meta.url), "utf8"));
  const { enabledKinds } = JSON.parse(await readFile(new URL("./media-config.json", import.meta.url), "utf8"));
  for (const { kind, id } of collectSources(rows, enabledKinds)) {
    if (!catalog.items[kind]?.[id]) throw new Error(`필수 최적화 미디어 누락: ${kind}:${id}`);
  }
  const needed = new Set();
  for (const group of Object.values(catalog.items)) for (const entry of Object.values(group)) for (const variant of [entry.card, entry.detail]) {
    const path = assetPath(directory, variant.url);
    if (!await verifiedAsset(directory, variant.url)) throw new Error(`미디어 누락 또는 손상: ${variant.url}`);
    needed.add(path);
  }
  let files = 0, bytes = 0;
  async function walk(root) {
    for (const entry of await readdir(root, { withFileTypes: true })) {
      const path = join(root, entry.name);
      if (entry.isDirectory()) { await walk(path); continue; }
      // Prune only unreferenced generated files inside this fresh dist build.
      if (path.startsWith(join(directory, "media") + "/") && !needed.has(path)) { await rm(path); continue; }
      if (published) await checkPublicFile(directory, path);
      const size = (await stat(path)).size;
      if (size > 25 * 1024 * 1024) throw new Error(`Cloudflare 파일당 25 MiB 초과: ${path}`);
      files++; bytes += size;
    }
  }
  await walk(directory);
  if (files > 20_000) throw new Error(`Cloudflare 무료 정적 파일 20,000개 초과: ${files}`);
  return { files, bytes, mediaFiles: needed.size, limit: 20_000 };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) checkMedia(resolve(process.argv[2] || "dist")).then(result => console.log(JSON.stringify(result))).catch(error => { console.error(error.message); process.exitCode = 1; });
