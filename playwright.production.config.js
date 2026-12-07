import { defineConfig } from "@playwright/test";
import { accessCodeHash, accessKey } from "./src/access-code.js";

// Learning pages ask for the PDF access code; tests start as a device that already entered it.
const unlocked = { cookies: [], origins: [{ origin: "http://127.0.0.1:4174", localStorage: [{ name: accessKey, value: accessCodeHash }] }] };

export default defineConfig({
  testDir: "./tests/production",
  workers: 2,
  use: { baseURL: "http://127.0.0.1:4174", storageState: unlocked, browserName: "chromium", reducedMotion: "reduce" },
  webServer: {
    command: "npm run preview -- --host 127.0.0.1 --port 4174 --strictPort",
    url: "http://127.0.0.1:4174/",
    reuseExistingServer: false,
  },
});
