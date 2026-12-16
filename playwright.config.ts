import { defineConfig, devices } from "@playwright/test";

const preview = "http://127.0.0.1:4173";
const development = "http://127.0.0.1:4174";

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.pw.ts",
  timeout: 30_000,
  expect: { timeout: 7_000 },
  fullyParallel: true,
  workers: 2,
  retries: 0,
  forbidOnly: Boolean(process.env.CI),
  reporter: [["list"], ["html", { open: "never" }], ["json", { outputFile: "test-results/results.json" }]],
  use: {
    baseURL: preview,
    actionTimeout: 8_000,
    timezoneId: "UTC",
    locale: "en-US",
    serviceWorkers: "block",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: {
      args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"],
    },
  },
  projects: [
    {
      name: "desktop",
      testIgnore: "**/*.dev.pw.ts",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    {
      name: "mobile",
      testMatch: "**/responsive.pw.ts",
      use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } },
    },
    {
      name: "development",
      testMatch: "**/*.dev.pw.ts",
      use: { ...devices["Desktop Chrome"], baseURL: development },
    },
  ],
  webServer: [
    {
      command: "node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4173 --strictPort",
      url: preview,
      reuseExistingServer: false,
    },
    {
      command: "node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4174 --strictPort",
      url: development + "/e2e/harness/",
      reuseExistingServer: false,
    },
  ],
});
