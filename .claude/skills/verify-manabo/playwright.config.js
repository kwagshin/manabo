import { defineConfig } from "@playwright/test";

const url = process.env.MANABO_URL;
const evidence = process.env.MANABO_EVIDENCE;
if (!url || !evidence) throw new Error("Run journeys through scripts/manabo drive, which sets MANABO_URL and MANABO_EVIDENCE.");

export default defineConfig({
  testDir: "./journeys",
  outputDir: `${evidence}/playwright`,
  workers: 1,
  retries: 0,
  reporter: [["list"], ["json", { outputFile: `${evidence}/report.json` }], ["html", { outputFolder: `${evidence}/html`, open: "never" }]],
  use: {
    baseURL: url,
    browserName: "chromium",
    reducedMotion: "reduce",
    locale: "ko-KR",
    viewport: { width: 1280, height: 900 },
    trace: "on",
    screenshot: "on",
  },
});
