import { defineConfig, devices } from "@playwright/test";
import { apiURL, webURL } from "./tests/fixtures/urls.mjs";

export default defineConfig({
  testDir: "./tests/browser",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  timeout: 45_000,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: webURL,
    ...devices["Desktop Chrome"],
    channel: "chromium",
    reducedMotion: "reduce",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: [
    {
      command: "node tests/fixtures/server.mjs",
      url: apiURL + "/api/v1/auth/me",
      reuseExistingServer: false,
      timeout: 30_000,
    },
    {
      command:
        "node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3100",
      env: { API_INTERNAL_URL: apiURL },
      url: webURL,
      reuseExistingServer: false,
      timeout: 30_000,
    },
  ],
});
