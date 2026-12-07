import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
import { readFileSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { studyNavigation } from "./scripts/study-nav.mjs";
import { studyPages, studyTemplatePath, writeStudyPages } from "./scripts/study-pages.mjs";
import { readStories } from "./scripts/story-pages.mjs";
import { writeKanjiListData } from "./scripts/kanji-list-data.mjs";
import { accessCodeHash, accessKey, gatedPath } from "./src/access-code.js";

const generator = fileURLToPath(new URL("./scripts/material-pages.mjs", import.meta.url));
const starpathBuilder = fileURLToPath(new URL("./previews/starpath/scripts/build.mjs", import.meta.url));
const starpathPreview = fileURLToPath(new URL("./previews/starpath/preview.py", import.meta.url));
function generateMaterials() {
  // A fresh Node process reads the newly generated route index on every data change.
  return JSON.parse(execFileSync(process.execPath, [generator], { encoding: "utf8" }));
}

writeStudyPages();
writeKanjiListData();
const materials = generateMaterials();
const pageNames = ["index", "404", "textbook/index", "quiz/index", "quiz/choice/index",
  ...studyPages.map(page => page.path + "/index"), ...materials.map(page => page.path + "/index"),
  "about/index", "guide/index", "privacy-policy/index", "copyright/index", "contact/index"];
const accessGate = readFileSync(new URL("./src/access-gate.js", import.meta.url), "utf8")
  .replaceAll("__ACCESS_KEY__", accessKey).replaceAll("__ACCESS_HASH__", accessCodeHash);
const htmlPaths = new Set(pageNames.map(name => "/" + name + ".html"));
// The Starpath publisher adds this page after Vite bundles the other HTML entries.
htmlPaths.add("/learn/game/index.html");
// Pages written after the AdSense decision (KS-40) carry no AdSense markup.
const adFreePaths = new Set(["/guide/index.html"]);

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

function homeCounts() {
  const kanji = JSON.parse(readFileSync(new URL("./data/source/kanji.json", import.meta.url), "utf8"));
  const counts = {
    MINISTRY: kanji.filter(row => typeof row["문부성"] === "number").length,
    REFERENCE: kanji.filter(row => row["학년"] === "참고").length,
    STORY: readStories().length,
  };
  return key => counts[key].toLocaleString("ko-KR");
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
    name: "removed-materials",
    configureServer(server) { server.middlewares.use(removedMaterials); return notFoundPage(server, false); },
    configurePreviewServer(server) { server.middlewares.use(removedMaterials); return notFoundPage(server, true); },
  }, {
    name: "home-study-navigation",
    transformIndexHtml(html, context) {
      if (context.path !== "/index.html" && context.path !== "/") return;
      const count = homeCounts();
      return html.replace("<!-- STUDY_NAV -->", studyNavigation()).replace(/\{\{(MINISTRY|REFERENCE|STORY)_COUNT\}\}/g, (_, key) => count(key));
    },
  }, {
    name: "adsense-site-verification",
    transformIndexHtml: (html, context) => adFreePaths.has(context.path) ? undefined : [{
      tag: "meta",
      attrs: { name: "google-adsense-account", content: "ca-pub-6751763449937427" },
      injectTo: "head",
    }],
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
    name: "access-gate",
    transformIndexHtml: {
      order: "pre",
      handler: (html, context) => gatedPath.test(context.path) ? [{
        tag: "script", attrs: { "data-access-gate": "" }, children: accessGate, injectTo: "head-prepend",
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
        if (path === studyTemplatePath || path.endsWith("/src/jlpt-words.html") || path.endsWith("/data/jlpt-words/counts.json") ||
            /\/src\/(materials\.html|(?:entry-art-zoom|material-directory-data|study-path|reading-groups|kanji-components|media|image-sources)\.js)$/.test(path) ||
            /\/scripts\/(material-directory|material-pages|character-pages|story-pages|html)\.mjs$/.test(path) ||
            catalogDataChanged) generateMaterials();
        if (/\/previews\/starpath\/(?:data\/(?:overrides|shapes)\.json|scripts\/graph\.mjs)$/.test(path) || path.endsWith("/src/starpath-relations.js")) generateMaterials();
        if (/\/previews\/starpath\/(?:src\/template\.html|data\/(?:shapes|overrides)\.json|scripts\/(?:graph|build)\.mjs|preview\.py)$/.test(path) || path.endsWith("/src/starpath-relations.js")) {
          server.ws.send({ type: "full-reload" });
        }
      });
    },
  }, {
    name: "material-sitemap",
    apply: "build",
    closeBundle() {
      const base = readFileSync(new URL("./public/sitemap.xml", import.meta.url), "utf8");
      const additional = materials.filter(page => page.index && page.path !== "kanji")
        .map(page => `  <url><loc>https://kanjimanabo.com/${page.path}/</loc></url>`).join("\n");
      writeFileSync(new URL("./dist/sitemap.xml", import.meta.url), base.replace("</urlset>", `${additional}\n</urlset>`));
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
