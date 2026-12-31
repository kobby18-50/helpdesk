import type { APIRequestContext, BrowserContext, Page } from "@playwright/test";
import { signIn, signInAsAdmin } from "./support/auth";
import { expect, test } from "./support/fixtures";
import { deactivateUser, reactivateUser, revokeSessions, setPassword, uniquePassword } from "./support/users";

const SESSION_COOKIE = /session_token$/;
const INVALID_CREDENTIALS = "Invalid email or password";
const DEACTIVATED = "Your account has been deactivated. Contact an administrator.";

async function sessionCookie(context: BrowserContext) {
  const cookie = (await context.cookies()).find((c) => SESSION_COOKIE.test(c.name));
  if (!cookie) throw new Error("No session cookie was set");
  return cookie;
}

/** Calls get-session with only the given cookie, outside any browser context. */
async function getSessionWithCookie(
  request: APIRequestContext,
  cookie: { name: string; value: string },
) {
  const response = await request.get("/api/auth/get-session", {
    headers: { Cookie: `${cookie.name}=${cookie.value}` },
  });
  expect(response.ok()).toBe(true);
  return (await response.json()) as { user: { email: string } } | null;
}

async function submitLogin(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test.describe("session persistence", () => {
  test("the session survives a page reload", async ({ page, createUser }) => {
    const agent = createUser();
    await signIn(page, agent);

    await page.reload();

    await expect(page.getByRole("heading", { name: `Welcome, ${agent.name}` })).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  });

  test("a new tab in the same browser context is signed in", async ({ page, context, createUser }) => {
    const agent = createUser();
    await signIn(page, agent);

    const secondTab = await context.newPage();
    await secondTab.goto("/");

    await expect(secondTab.getByRole("heading", { name: `Welcome, ${agent.name}` })).toBeVisible();
  });

  test("a separate browser context is not signed in", async ({ page, browser, baseURL }) => {
    await signInAsAdmin(page);

    const otherContext = await browser.newContext({ baseURL });
    try {
      const otherPage = await otherContext.newPage();
      await otherPage.goto("/");
      await expect(otherPage).toHaveURL(/\/login$/);
      await expect(otherPage.getByRole("button", { name: "Sign in" })).toBeVisible();
    } finally {
      await otherContext.close();
    }
  });

  test("the session cookie is HttpOnly and SameSite=Lax", async ({ page, context }) => {
    await signInAsAdmin(page);

    const cookie = await sessionCookie(context);

    expect(cookie.httpOnly).toBe(true);
    expect(cookie.sameSite).toBe("Lax");
  });

  test("the session cookie cannot be read from page scripts", async ({ page }) => {
    await signInAsAdmin(page);

    const visibleCookies = await page.evaluate(() => document.cookie);

    expect(visibleCookies).not.toMatch(/session_token/);
  });
});

test.describe("sign out", () => {
  test("signing out returns to the login page and protected pages redirect there", async ({
    page,
  }) => {
    await signInAsAdmin(page);

    await page.getByRole("button", { name: "Sign out" }).click();

    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
    for (const path of ["/", "/users"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login$/);
    }
  });

  test("the browser back button does not reveal protected content after sign-out", async ({
    page,
  }) => {
    await signInAsAdmin(page);
    await page.getByRole("link", { name: "Users" }).click();
    await expect(page.getByRole("heading", { name: "Users" })).toBeVisible();

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goBack();

    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("button", { name: "Sign out" })).toBeHidden();
    await expect(page.getByRole("heading", { name: /^Welcome, / })).toBeHidden();
  });

  test("the old session cookie stops working after sign-out", async ({
    page,
    context,
    request,
    createUser,
  }) => {
    const agent = createUser();
    await signIn(page, agent);
    const cookie = await sessionCookie(context);
    expect((await getSessionWithCookie(request, cookie))?.user.email).toBe(agent.email);

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login$/);

    expect(await getSessionWithCookie(request, cookie)).toBeNull();
    expect((await context.cookies()).some((c) => SESSION_COOKIE.test(c.name))).toBe(false);
  });

  test("signing out in one tab signs out the other tab on its next load", async ({
    page,
    context,
    createUser,
  }) => {
    const agent = createUser();
    await signIn(page, agent);
    const secondTab = await context.newPage();
    await secondTab.goto("/");
    await expect(secondTab.getByRole("button", { name: "Sign out" })).toBeVisible();

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await secondTab.reload();

    await expect(secondTab).toHaveURL(/\/login$/);
  });
});

test.describe("server-side session changes", () => {
  test("revoking a user's sessions signs them out on the next page load", async ({
    page,
    context,
    request,
    createUser,
  }) => {
    const agent = createUser();
    await signIn(page, agent);
    const cookie = await sessionCookie(context);

    revokeSessions(agent.id);
    await page.reload();

    await expect(page).toHaveURL(/\/login$/);
    expect(await getSessionWithCookie(request, cookie)).toBeNull();
  });

  test("a user can sign in again after their sessions are revoked", async ({
    page,
    createUser,
  }) => {
    const agent = createUser();
    await signIn(page, agent);
    revokeSessions(agent.id);
    await page.reload();
    await expect(page).toHaveURL(/\/login$/);

    await signIn(page, agent);

    await expect(page.getByRole("heading", { name: `Welcome, ${agent.name}` })).toBeVisible();
  });

  test("revoking one user's sessions does not sign out other users", async ({
    page,
    browser,
    baseURL,
    createUser,
  }) => {
    const agent = createUser();
    const bystander = createUser();
    await signIn(page, bystander);
    const agentContext = await browser.newContext({ baseURL });
    try {
      await signIn(await agentContext.newPage(), agent);

      revokeSessions(agent.id);
      await page.reload();

      await expect(page.getByRole("heading", { name: `Welcome, ${bystander.name}` })).toBeVisible();
    } finally {
      await agentContext.close();
    }
  });

  test("deactivating a signed-in user signs them out on the next page load", async ({
    page,
    createUser,
  }) => {
    const agent = createUser();
    await signIn(page, agent);

    deactivateUser(agent.id);
    await page.reload();

    await expect(page).toHaveURL(/\/login$/);
  });

  test("a deactivated user cannot sign in and is told their account is deactivated", async ({
    page,
    createUser,
  }) => {
    const agent = createUser();
    deactivateUser(agent.id);

    await submitLogin(page, agent.email, agent.password);

    await expect(page.getByRole("alert")).toHaveText(DEACTIVATED);
    await expect(page).toHaveURL(/\/login$/);
    await page.goto("/");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("a deactivated user with a wrong password gets the generic error", async ({
    page,
    createUser,
  }) => {
    // The inactive check runs after the password check, so account status isn't revealed.
    const agent = createUser();
    deactivateUser(agent.id);

    await submitLogin(page, agent.email, `wrong-${crypto.randomUUID()}`);

    await expect(page.getByRole("alert")).toHaveText(INVALID_CREDENTIALS);
  });

  test("a reactivated user can sign in again", async ({ page, createUser }) => {
    const agent = createUser();
    deactivateUser(agent.id);
    reactivateUser(agent.id);

    await signIn(page, agent);

    await expect(page.getByRole("heading", { name: `Welcome, ${agent.name}` })).toBeVisible();
  });

  test("an admin password reset signs the user out; only the new password works", async ({
    page,
    createUser,
  }) => {
    const agent = createUser();
    await signIn(page, agent);
    const newPassword = uniquePassword();

    setPassword(agent.id, newPassword);
    await page.reload();
    await expect(page).toHaveURL(/\/login$/);

    await submitLogin(page, agent.email, agent.password);
    await expect(page.getByRole("alert")).toHaveText(INVALID_CREDENTIALS);

    await signIn(page, { email: agent.email, password: newPassword });
    await expect(page.getByRole("heading", { name: `Welcome, ${agent.name}` })).toBeVisible();
  });
});
