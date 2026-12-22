import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { expect, type Page } from "@playwright/test";

// The e2e admin is seeded from server/.env.test on every run (db:test:prepare). Read the
// same file here so tests never hard-code credentials. Parsed into a local object rather
// than loaded into process.env, so it can't leak into the web servers Playwright starts.
const ENV_TEST_PATH = new URL("../../../server/.env.test", import.meta.url);

function readAdminCredentials(): { email: string; password: string } {
  let contents: string;
  try {
    contents = readFileSync(ENV_TEST_PATH, "utf8");
  } catch {
    throw new Error(
      "server/.env.test is missing - copy server/.env.test.example to server/.env.test",
    );
  }
  const vars = parseEnv(contents);
  const email = vars.ADMIN_EMAIL;
  const password = vars.ADMIN_PASSWORD;
  if (!email || !password) {
    throw new Error("ADMIN_EMAIL and ADMIN_PASSWORD must be set in server/.env.test");
  }
  // The seed lowercases emails, so sign in with the stored form.
  return { email: email.toLowerCase(), password };
}

export const adminCredentials = readAdminCredentials();

/** Sign in through the login form and wait until the signed-in layout is shown. */
export async function signIn(page: Page, credentials: { email: string; password: string }) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(credentials.email);
  await page.getByLabel("Password").fill(credentials.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
}

/** Sign in as the seeded e2e admin. */
export function signInAsAdmin(page: Page) {
  return signIn(page, adminCredentials);
}
