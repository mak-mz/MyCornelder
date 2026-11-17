import { defineConfig, devices } from "@playwright/test";

const PORT = process.env.PORT ?? "3000";
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  // `next dev` compiles routes on first hit; give assertions room for that.
  timeout: 60_000,
  expect: { timeout: 15_000 },
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "on-first-retry",
    locale: "pt-PT",
    timezoneId: "Africa/Maputo",
  },
  projects: [
    { name: "setup", testMatch: /.*\.setup\.ts/, use: { ...devices["Desktop Chrome"] } },
    {
      name: "desktop-chromium",
      testIgnore: [/.*\.setup\.ts/, /exclusive\.spec\.ts/],
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "mobile-chromium",
      testIgnore: [/.*\.setup\.ts/, /exclusive\.spec\.ts/],
      dependencies: ["setup"],
      use: { ...devices["Pixel 7"] },
    },
    {
      // Site-wide changes (campaign pop-ups) run alone, after everything else.
      name: "exclusive",
      testMatch: /exclusive\.spec\.ts/,
      dependencies: ["desktop-chromium", "mobile-chromium"],
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "npm run dev",
    url: baseURL,
    // No calls to the free translation service from test runs.
    env: { TRANSLATION_ENGINE: "off" },
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
