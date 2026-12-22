import { defineConfig, devices } from "@playwright/test";

// End-to-end tests run against their own API, client and database, on ports that don't
// clash with `bun run dev` (3000/5173):
//   API    http://localhost:3100  (server, NODE_ENV=test -> server/.env.test -> helpdesk_test)
//   Client http://localhost:5180  (Vite, proxying /api to the test API)
// The test database is reset and the e2e admin (ADMIN_* in server/.env.test) seeded on
// every run.
const API_URL = "http://localhost:3100";
const CLIENT_URL = "http://localhost:5180";
const isCI = !!process.env.CI;

export default defineConfig({
  testDir: "./tests",
  // All tests share one database, so run them one at a time.
  fullyParallel: false,
  workers: 1,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  reporter: [["html", { open: "never" }], ["list"]],
  use: {
    baseURL: CLIENT_URL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      name: "API",
      command: "bun run db:test:prepare && bun run start:test",
      cwd: "../server",
      url: `${API_URL}/api/health`,
      // Never reuse: every run must start from a freshly reset database.
      reuseExistingServer: false,
      timeout: 120_000,
      stdout: "pipe",
    },
    {
      name: "Client",
      // --bypass-lock: Vite 8 otherwise refuses to start while `bun run dev` is running.
      command: "bun run dev --port 5180 --strictPort --bypass-lock",
      cwd: "../client",
      url: CLIENT_URL,
      reuseExistingServer: false,
      timeout: 120_000,
      env: { API_PROXY_TARGET: API_URL },
    },
  ],
});
