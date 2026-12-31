import { Roles } from "core";
import { adminCredentials, signIn, signInAsAdmin } from "./support/auth";
import { expect, test } from "./support/fixtures";

const INVALID_CREDENTIALS = "Invalid email or password";

test.describe("login form validation", () => {
  test("submitting an empty form shows both field errors and sends no request", async ({
    page,
  }) => {
    const signInRequests: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("/api/auth/sign-in")) signInRequests.push(request.url());
    });
    await page.goto("/login");

    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page.getByText("Enter a valid email address.")).toBeVisible();
    await expect(page.getByText("Enter your password.")).toBeVisible();
    await expect(page.getByLabel("Email")).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByLabel("Password")).toHaveAttribute("aria-invalid", "true");
    await expect(page).toHaveURL(/\/login$/);
    expect(signInRequests).toEqual([]);
  });

  test("an invalid email format is rejected before any request is sent", async ({ page }) => {
    const signInRequests: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("/api/auth/sign-in")) signInRequests.push(request.url());
    });
    await page.goto("/login");

    await page.getByLabel("Email").fill("not-an-email");
    await page.getByLabel("Password").fill("some-password");
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page.getByText("Enter a valid email address.")).toBeVisible();
    await expect(page.getByLabel("Email")).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByText("Enter your password.")).toBeHidden();
    await expect(page).toHaveURL(/\/login$/);
    expect(signInRequests).toEqual([]);
  });

  test("an email error appears when the field loses focus", async ({ page }) => {
    await page.goto("/login");

    await page.getByLabel("Email").fill("still-typing");
    await expect(page.getByText("Enter a valid email address.")).toBeHidden();
    await page.getByLabel("Password").focus();

    await expect(page.getByText("Enter a valid email address.")).toBeVisible();
  });

  test("pressing Enter on an empty form shows both field errors", async ({ page }) => {
    await page.goto("/login");

    await page.getByLabel("Email").press("Enter");

    await expect(page.getByText("Enter a valid email address.")).toBeVisible();
    await expect(page.getByText("Enter your password.")).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test("field errors clear once the input is fixed", async ({ page }) => {
    await page.goto("/login");
    // Touch both fields while empty, so both show their errors.
    await page.getByLabel("Email").focus();
    await page.getByLabel("Password").focus();
    await page.getByLabel("Email").focus();
    await expect(page.getByText("Enter a valid email address.")).toBeVisible();
    await expect(page.getByText("Enter your password.")).toBeVisible();

    await page.getByLabel("Email").fill("someone@example.com");
    await page.getByLabel("Password").fill("x");

    await expect(page.getByText("Enter a valid email address.")).toBeHidden();
    await expect(page.getByText("Enter your password.")).toBeHidden();
    await expect(page.getByLabel("Email")).toHaveAttribute("aria-invalid", "false");
    await expect(page.getByLabel("Password")).toHaveAttribute("aria-invalid", "false");
  });
});

test.describe("failed sign-in", () => {
  test("a wrong password shows a generic error and keeps the user on the login page", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(adminCredentials.email);
    await page.getByLabel("Password").fill(`wrong-${crypto.randomUUID()}`);
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page.getByRole("alert")).toHaveText(INVALID_CREDENTIALS);
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("button", { name: "Sign in" })).toBeEnabled();
  });

  test("an unknown email shows the same error as a wrong password", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(`nobody-${crypto.randomUUID()}@example.com`);
    await page.getByLabel("Password").fill("some-password");
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page.getByRole("alert")).toHaveText(INVALID_CREDENTIALS);
    await expect(page).toHaveURL(/\/login$/);
  });

  test("the user can retry with the correct password after a failed attempt", async ({
    page,
    createUser,
  }) => {
    const agent = createUser();
    await page.goto("/login");
    await page.getByLabel("Email").fill(agent.email);
    await page.getByLabel("Password").fill(`wrong-${crypto.randomUUID()}`);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("alert")).toHaveText(INVALID_CREDENTIALS);

    await page.getByLabel("Password").fill(agent.password);
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", { name: `Welcome, ${agent.name}` })).toBeVisible();
  });

  test("the sign-in button is disabled and shows progress while signing in", async ({
    page,
  }) => {
    // Hold the real sign-in request (not mocked) until the busy state has been checked.
    let release!: () => void;
    const released = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/api/auth/sign-in/email", async (route) => {
      await released;
      await route.continue();
    });
    await page.goto("/login");
    await page.getByLabel("Email").fill(adminCredentials.email);
    await page.getByLabel("Password").fill(adminCredentials.password);
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page.getByRole("button", { name: "Signing in…" })).toBeDisabled();
    release();

    await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  });
});

test.describe("successful sign-in", () => {
  test("admin lands on the home page with their name and the Users link", async ({ page }) => {
    await signInAsAdmin(page);

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", { name: /^Welcome, / })).toBeVisible();
    await expect(page.getByRole("link", { name: "Users" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Helpdesk" })).toBeVisible();
  });

  test("the admin can open the Users page from the nav", async ({ page }) => {
    await signInAsAdmin(page);

    await page.getByRole("link", { name: "Users" }).click();

    await expect(page).toHaveURL(/\/users$/);
    await expect(page.getByRole("heading", { name: "Users" })).toBeVisible();
  });

  test("the email is case-insensitive at sign-in", async ({ page, createUser }) => {
    const agent = createUser();

    await signIn(page, { email: agent.email.toUpperCase(), password: agent.password });

    await expect(page.getByRole("heading", { name: `Welcome, ${agent.name}` })).toBeVisible();
  });

  test("the password is case-sensitive", async ({ page, createUser }) => {
    const agent = createUser();
    await page.goto("/login");
    await page.getByLabel("Email").fill(agent.email);
    await page.getByLabel("Password").fill(agent.password.toUpperCase());
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page.getByRole("alert")).toHaveText(INVALID_CREDENTIALS);
  });

  test("agent signs in without a Users link in the nav", async ({ page, createUser }) => {
    const agent = createUser({ role: Roles.AGENT });

    await signIn(page, agent);

    await expect(page.getByText(agent.name, { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: `Welcome, ${agent.name}` })).toBeVisible();
    await expect(page.getByRole("link", { name: "Users" })).toBeHidden();
  });

  test("agent visiting /users is sent to the home page", async ({ page, createUser }) => {
    const agent = createUser({ role: Roles.AGENT });
    await signIn(page, agent);

    await page.goto("/users");

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", { name: `Welcome, ${agent.name}` })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Users" })).toBeHidden();
  });

  test("a second admin created later also gets the Users link", async ({
    page,
    createUser,
  }) => {
    const admin = createUser({ role: Roles.ADMIN });

    await signIn(page, admin);

    await expect(page.getByRole("link", { name: "Users" })).toBeVisible();
  });
});

test.describe("redirects", () => {
  test("a signed-out visit to /users goes to /login and returns to /users after sign-in", async ({
    page,
  }) => {
    await page.goto("/users");
    await expect(page).toHaveURL(/\/login$/);

    await page.getByLabel("Email").fill(adminCredentials.email);
    await page.getByLabel("Password").fill(adminCredentials.password);
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page).toHaveURL(/\/users$/);
    await expect(page.getByRole("heading", { name: "Users" })).toBeVisible();
  });

  test("an agent returned to /users after sign-in is still sent to the home page", async ({
    page,
    createUser,
  }) => {
    const agent = createUser({ role: Roles.AGENT });
    await page.goto("/users");
    await expect(page).toHaveURL(/\/login$/);

    await page.getByLabel("Email").fill(agent.email);
    await page.getByLabel("Password").fill(agent.password);
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", { name: `Welcome, ${agent.name}` })).toBeVisible();
  });

  test("a signed-out visit to the home page goes to /login", async ({ page }) => {
    await page.goto("/");

    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  });

  test("an unknown route sends a signed-out user to /login", async ({ page }) => {
    await page.goto(`/no-such-page-${crypto.randomUUID()}`);

    await expect(page).toHaveURL(/\/login$/);
  });

  test("an unknown route sends a signed-in user to the home page", async ({ page }) => {
    await signInAsAdmin(page);

    await page.goto(`/no-such-page-${crypto.randomUUID()}`);

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", { name: /^Welcome, / })).toBeVisible();
  });

  test("a signed-in user visiting /login is redirected to the home page", async ({ page }) => {
    await signInAsAdmin(page);

    await page.goto("/login");

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
    await expect(page.getByLabel("Password")).toBeHidden();
  });
});
