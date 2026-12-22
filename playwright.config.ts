import { defineConfig, devices } from "@playwright/test";

const testUrl = process.env.DATABASE_URL_TEST?.trim() ?? "";

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  use: {
    baseURL: "http://localhost:3001",
    trace: "on-first-retry",
  },
  webServer: testUrl
    ? {
        command: "npx next start --port 3001",
        url: "http://localhost:3001",
        reuseExistingServer: false,
        env: {
          ...process.env,
          DATABASE_URL: testUrl,
          NEXTAUTH_URL: "http://localhost:3001",
          APP_BASE_URL: "http://localhost:3001",
        },
      }
    : undefined,
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
