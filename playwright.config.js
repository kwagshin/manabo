import { defineConfig } from "@playwright/test";
import { accessCodeHash, accessKey } from "./src/access-code.js";

// Learning pages ask for the PDF access code; tests start as a device that already entered it.
const unlocked = { cookies: [], origins: [{ origin: "http://127.0.0.1:4173", localStorage: [{ name: accessKey, value: accessCodeHash }] }] };

export default defineConfig({
  testDir: "./tests/browser",
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: process.env.CI
    ? [["dot"], ["github"], ["html", { open: "never" }]]
    : "list",
  use: {
    baseURL: "http://127.0.0.1:4173",
    storageState: unlocked,
    browserName: "chromium",
    reducedMotion: "reduce",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 4173 --strictPort",
    url: "http://127.0.0.1:4173/",
    reuseExistingServer: false,
  },
});
