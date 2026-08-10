import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  retries: process.env.CI ? 2 : 0,
  use: {
    baseURL: "http://127.0.0.1:5174",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command:
        "DATABASE_PATH=./data/e2e.sqlite npm run e2e:setup --workspace backend && PORT=3001 DATABASE_PATH=./data/e2e.sqlite npm run dev --workspace backend",
      url: "http://127.0.0.1:3001/api/v1/auth/me",
      reuseExistingServer: false,
    },
    {
      command:
        "E2E_BACKEND_PORT=3001 npm run dev --workspace viewer -- --port 5174",
      url: "http://127.0.0.1:5174",
      reuseExistingServer: false,
    },
  ],
});
