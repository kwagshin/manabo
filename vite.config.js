import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { studyPages, studyTemplatePath, writeStudyPages } from "./scripts/study-pages.mjs";
import { writeKanjiListData } from "./scripts/kanji-list-data.mjs";
import { renderTip, tips } from "./scripts/study-tips.mjs";
import { renderGuideSamples } from "./scripts/guide-samples.mjs";
import { escapeHtml } from "./scripts/html.mjs";
import { accessCodeHash, accessKey, gatedPath } from "./src/access-code.js";

const generator = fileURLToPath(new URL("./scripts/material-pages.mjs", import.meta.url));
const starpathBuilder = fileURLToPath(new URL("./previews/starpath/scripts/build.mjs", import.meta.url));
const starpathPreview = fileURLToPath(new URL("./previews/starpath/preview.py", import.meta.url));
const guideContent = new URL("./src/guide-content.html", import.meta.url);
const guideCopy = {
  home: {
    STUDY_WRITING: "PDF에 마음껏 써 보고, 막히는 글자는 눌러서 웹에서 이어 보세요.",
    STEP_WRITE: "PDF에 쓰면서 외우기",
    STEP_LOOKUP: "한자 도감에서 찾아보기",
    STEP_REVIEW: "한자 학습에서 복습하기",
    WEB_CATALOG: "한자 도감에서는 JLPT 급수나 획수로 글자를 찾아 뜻과 읽기를 볼 수 있어요.",
    WEB_STUDY: "한자 학습에서는 사지선다·단어·독해로 배운 글자를 다시 꺼내 봐요.",
    FEATURE_CATALOG: "검색 한 번이면 그림, 획순, 읽는 법이 나와요.",
    FEATURE_STUDY: "문제와 독해로 복습하고, 한자 별길로 이어진 한자도 만나 보세요.",
    EXAMPLES_TITLE: "그림으로 이어서 기억해요",
    EXAMPLES_PICTURES: "같은 조각이 들어간 한자끼리 이어 보면, 모양이 그림으로 남아요.",
    EXAMPLES_CATALOG: "나머지 글자들은 한자 도감에서 기다리고 있어요.",
  },
  guide: {
    STUDY_WRITING: "PDF에 직접 써보고, 책 속 한자를 클릭하여 웹으로 와 학습하세요.",
    STEP_WRITE: "PDF 책으로 쓰면서 공부",
    STEP_LOOKUP: "웹, 한자 도감에서 정보 확인",
    STEP_REVIEW: "웹, 한자 학습에서 복습",
    WEB_CATALOG: "한자 도감에서 JLPT 급수나 획수로 한자를 골라 뜻과 읽기를 확인하세요.",
    WEB_STUDY: "한자 학습에서는 사지선다·단어·독해로 배운 글자를 복습하세요.",
    FEATURE_CATALOG: "한자를 검색해 그림·획순·읽는 법을 확인하세요.",
    FEATURE_STUDY: "문제·독해로 복습하고, 별길로 관련 한자를 찾아보세요.",
    EXAMPLES_TITLE: "그림으로 쉽게 기억해요",
    EXAMPLES_PICTURES: "같은 조각이 들어간 한자를 이어 보고, 글자 모양을 그림과 연결해 보세요.",
    EXAMPLES_CATALOG: "한자 도감에서 더 많은 글자가 기다리고 있어요.",
  },
};

function generateMaterials() {
  // A fresh Node process reads the newly generated route index on every data change.
  return JSON.parse(execFileSync(process.execPath, [generator], { encoding: "utf8" }));
}

writeStudyPages();
writeKanjiListData();
const materials = generateMaterials();
const dictionary = materials.filter(page => page.path.startsWith("dictionary/"));
if (dictionary.length !== 2136) throw Error("상용한자 검색 페이지 수 오류: " + dictionary.length);
const entries = dictionary.map(({ path }) =>
  `  <url><loc>https://kanjimanabo.com/${encodeURI(path)}/</loc></url>`);
const sitemap = readFileSync(new URL("./public/sitemap.xml", import.meta.url), "utf8")
  .replace("</urlset>", () => entries.join("\n") + "\n</urlset>");
const pageNames = ["index", "404", "textbook/index", "quiz/index", "quiz/choice/index",
  ...tips.map(tip => tip.path + "/index"),
  ...studyPages.map(page => page.path + "/index"), ...materials.map(page => page.path + "/index"),
  "about/index", "guide/index", "privacy-policy/index", "copyright/index", "contact/index"];
const accessGate = readFileSync(new URL("./src/access-gate.js", import.meta.url), "utf8")
  .replaceAll("__ACCESS_KEY__", accessKey).replaceAll("__ACCESS_HASH__", accessCodeHash);
// Only a Playwright dev server substitutes the fixture. Static builds always use the book value.
const testHash = process.env.MANABO_BROWSER_TEST_HASH;
if (testHash && !/^[a-f0-9]{64}$/.test(testHash)) throw Error("Invalid browser test hash");
const htmlPaths = new Set(pageNames.map(name => "/" + name + ".html"));
// The Starpath publisher adds this page after Vite bundles the other HTML entries.
htmlPaths.add("/learn/game/index.html");
// Pages written after the AdSense decision (KS-40) carry no AdSense markup.
const adFreePaths = new Set(["/", "/index.html", "/guide/", "/guide/index.html"]);

function notFoundPage(server, built) {
  return () => server.middlewares.use(async (req, res, next) => {
    if (!["GET", "HEAD"].includes(req.method)) return next();
    try {
      const path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
      if (htmlPaths.has(path)) return next();
      const page = readFileSync(new URL(built ? "./dist/404.html" : "./404.html", import.meta.url), "utf8");
      const body = built ? page : await server.transformIndexHtml("/404.html", page);
      res.writeHead(404, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" });
      res.end(req.method === "HEAD" ? undefined : body);
    } catch (error) { next(error); }
  });
}

function removedMaterials(req, res, next) {
  const path = new URL(req.url, "http://localhost").pathname;
  if (!/^\/materials(?:\/|$)/.test(path) && !/^\/data\/(?:source(?:\/|$)|(?:kanji|media)\.json$)/.test(path)) return next();
  res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("페이지를 찾을 수 없습니다.");
}

export default defineConfig({
  appType: "mpa",
  plugins: [{
    name: "dictionary-sitemap",
    configureServer(server) {
      server.middlewares.use("/sitemap.xml", (_req, res) => {
        res.setHeader("Content-Type", "application/xml; charset=utf-8");
        res.end(sitemap);
      });
    },
    writeBundle({ dir }) { writeFileSync(join(dir, "sitemap.xml"), sitemap); },
  }, {
    name: "removed-materials",
    configureServer(server) { server.middlewares.use(removedMaterials); return notFoundPage(server, false); },
    configurePreviewServer(server) { server.middlewares.use(removedMaterials); return notFoundPage(server, true); },
  }, {
    name: "adsense-site-verification",
    transformIndexHtml: (html, context) => adFreePaths.has(context.path) || context.path.startsWith("/tips/") || context.path.startsWith("/sample/") || context.path.startsWith("/dictionary/") ? undefined : [{
      tag: "meta",
      attrs: { name: "google-adsense-account", content: "ca-pub-6751763449937427" },
      injectTo: "head",
    }],
  }, {
    name: "guide-content",
    transformIndexHtml: {
      order: "pre",
      handler(html, { path }) {
        if (html.includes("<!-- study-tip -->")) return renderTip(html, path);
        const marker = "<!-- guide-content -->";
        if (!html.includes(marker)) return;
        const copy = path === "/" || path === "/index.html" ? guideCopy.home : guideCopy.guide;
        const content = readFileSync(guideContent, "utf8").trim()
          .replace(/\{\{(\w+)\}\}/g, (_, key) => escapeHtml(copy[key]));
        return renderGuideSamples(html.replace(marker, () => content));
      },
    },
  }, {
    name: "saved-theme-before-paint",
    transformIndexHtml: {
      order: "pre",
      handler: () => [{
        tag: "script",
        children: readFileSync(new URL("./src/theme-init.js", import.meta.url), "utf8"),
        injectTo: "head-prepend",
      }],
    },
  }, {
    name: "browser-test-admission",
    apply: "serve",
    transform(code, id) {
      if (testHash && id.endsWith("/src/access-code.js")) return code.replaceAll(accessCodeHash, testHash);
    },
  }, {
    name: "access-gate",
    transformIndexHtml: {
      order: "pre",
      handler: (html, context) => gatedPath.test(context.path) ? [{
        tag: "script", attrs: { "data-access-gate": "" }, children: context.server && testHash ? accessGate.replaceAll(accessCodeHash, testHash) : accessGate,
        injectTo: "head-prepend",
      }] : undefined,
    },
  }, {
    name: "study-pages",
    configureServer(server) {
      const devGame = join(tmpdir(), `manabo-starpath-dev-${process.pid}.html`);
      server.httpServer?.once("close", () => rmSync(devGame, { force: true }));
      const studyPaths = new Set(["/learn/", "/learn/choice/", "/reading/", "/learn/game/"]);
      server.middlewares.use(async (req, res, next) => {
        const path = new URL(req.url, "http://localhost").pathname;
        const cover = path.match(/^\/images\/(quiz-preview-starpath(?:-dark)?\.webp)$/);
        if (cover) {
          res.setHeader("Content-Type", "image/webp");
          res.end(readFileSync(new URL(`./previews/starpath/${cover[1]}`, import.meta.url)));
          return;
        }
        const normalized = path.endsWith("/index.html") ? path.slice(0, -10) : path.endsWith("/") ? path : `${path}/`;
        if (!studyPaths.has(normalized)) return next();
        try {
          if (normalized === "/learn/game/") execFileSync(process.execPath, [starpathBuilder, "--web", "--out", devGame], { stdio: "pipe" });
          const html = execFileSync("python3", [starpathPreview, "--render-dev", normalized], {
            encoding: "utf8", maxBuffer: 4 * 1024 * 1024, env: { ...process.env, MANABO_STARPATH_DEV_GAME: devGame },
          });
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.setHeader("Cache-Control", "no-store");
          res.end(await server.transformIndexHtml(req.url, html));
        } catch (error) { next(error); }
      });
      server.watcher.on("change", (path) => {
        const catalogDataChanged = /\/data\/source\/(kanji|media|stories)\.json$/.test(path) || path.endsWith("/data/textbook-kanji.md");
        if (catalogDataChanged) writeKanjiListData();
        if (path === studyTemplatePath || path.endsWith("/data/source/stories.json")) writeStudyPages();
        if (path === studyTemplatePath || path.endsWith("/src/jlpt-words.html") || path.endsWith("/src/review.html") || path.endsWith("/data/jlpt-words/counts.json") ||
            /\/src\/(materials\.html|(?:entry-art-zoom|material-directory-data|study-path|reading-groups|kanji-components|media|image-sources)\.js)$/.test(path) ||
            /\/scripts\/(material-directory|material-pages|character-pages|sample-pages|story-pages|html)\.mjs$/.test(path) ||
            /\/previews\/starpath\/(src\/template\.html|scripts\/render\.mjs)$/.test(path) ||
            catalogDataChanged) generateMaterials();
        if (/\/previews\/starpath\/(?:data\/(?:overrides|shapes)\.json|scripts\/graph\.mjs)$/.test(path) || path.endsWith("/src/starpath-relations.js")) generateMaterials();
        if (/\/previews\/starpath\/(?:src\/template\.html|data\/(?:shapes|overrides)\.json|scripts\/(?:graph|build)\.mjs|preview\.py)$/.test(path) || path.endsWith("/src/starpath-relations.js")) {
          server.ws.send({ type: "full-reload" });
        }
      });
    },
  }],
  build: {
    rollupOptions: {
      input: Object.fromEntries(
        pageNames.map(
          (page) => [page, fileURLToPath(new URL(`./${page}.html`, import.meta.url))],
        ),
      ),
    },
  },
});
