import type { Page } from "@playwright/test";
import { Roles } from "core";
import { adminCredentials, signIn, signInAsAdmin } from "./support/auth";
import { expect, test } from "./support/fixtures";
import { deactivateUser } from "./support/users";

const USERS_API = "**/api/users";
const LOAD_ERROR = "Couldn't load users. Please try again.";

// http-status-codes is not a dependency of the e2e workspace.
const UNAUTHORIZED = 401;
const FORBIDDEN = 403;

type ListedUser = { id: string; email: string; createdAt: string };

function usersNavLink(page: Page) {
  return page.getByRole("link", { name: "Users" });
}

/** The table row for a user, found by their unique email. */
function userRow(page: Page, email: string) {
  return page
    .getByRole("row")
    .filter({ has: page.getByRole("cell", { name: email, exact: true }) });
}

test.describe("users list", () => {
  test("an admin opens the list from the nav and sees each user's details", async ({
    page,
    createUser,
  }) => {
    const agent = createUser({ role: Roles.AGENT });
    await signInAsAdmin(page);

    const usersResponse = page.waitForResponse(USERS_API);
    await usersNavLink(page).click();
    const { users } = (await (await usersResponse).json()) as { users: ListedUser[] };

    await expect(page).toHaveURL(/\/users$/);
    await expect(page.getByRole("columnheader")).toHaveText([
      "Name",
      "Email",
      "Role",
      "Status",
      "Created",
    ]);

    // Format in the browser, so the expected date uses the same locale and time zone.
    const createdAt = users.find((user) => user.id === agent.id)?.createdAt;
    if (!createdAt) throw new Error("The created agent is missing from the API response");
    const createdDate = await page.evaluate(
      (iso) => new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(iso)),
      createdAt,
    );
    await expect(userRow(page, agent.email).getByRole("cell")).toHaveText([
      agent.name,
      agent.email,
      "Agent",
      "Active",
      createdDate,
    ]);

    const adminCells = userRow(page, adminCredentials.email).getByRole("cell");
    await expect(adminCells.nth(2)).toHaveText("Admin");
    await expect(adminCells.nth(3)).toHaveText("Active");
  });

  test("a deactivated user is still listed, as Inactive", async ({ page, createUser }) => {
    const agent = createUser();
    deactivateUser(agent.id);
    await signInAsAdmin(page);

    await usersNavLink(page).click();

    await expect(userRow(page, agent.email).getByRole("cell").nth(3)).toHaveText("Inactive");
  });

  test("a failed load is retried once, then shows an error the admin can retry", async ({
    page,
  }) => {
    await signInAsAdmin(page);
    let failedRequests = 0;
    await page.route(USERS_API, async (route) => {
      failedRequests += 1;
      await route.fulfill({ status: 500, json: { error: "Internal Server Error" } });
    });

    await usersNavLink(page).click();

    const alert = page.getByRole("alert");
    await expect(alert).toContainText(LOAD_ERROR);
    expect(failedRequests).toBe(2);
    await expect(page.getByRole("table")).toBeHidden();

    // The API recovers.
    await page.unroute(USERS_API);
    await alert.getByRole("button", { name: "Try again" }).click();

    await expect(userRow(page, adminCredentials.email)).toBeVisible();
    await expect(alert).toBeHidden();
  });

  test("after signing out and in again, the previous list is not shown while loading", async ({
    page,
    createUser,
  }) => {
    const agent = createUser();
    await signInAsAdmin(page);
    let pageLoads = 0;
    page.on("load", () => (pageLoads += 1));
    await usersNavLink(page).click();
    await expect(userRow(page, agent.email)).toBeVisible();

    // Leave the page first, so signing in again lands on the home page, not on /users.
    await page.getByRole("link", { name: "Helpdesk" }).click();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login$/);
    // Not signIn(): its page.goto would reload the page and empty the cache by itself.
    await page.getByLabel("Email").fill(adminCredentials.email);
    await page.getByLabel("Password").fill(adminCredentials.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("heading", { name: /^Welcome, / })).toBeVisible();

    // Hold the real request (not mocked), so only cached data could fill the table.
    let release!: () => void;
    const released = new Promise<void>((resolve) => (release = resolve));
    await page.route(USERS_API, async (route) => {
      await released;
      await route.continue();
    });
    const heldRequest = page.waitForRequest(USERS_API);
    await usersNavLink(page).click();
    await heldRequest;
    await expect(page.getByRole("main").getByRole("status", { name: "Loading" })).toBeVisible();
    await expect(page.getByRole("table")).toBeHidden();
    release();

    await expect(userRow(page, agent.email)).toBeVisible();
    // A page reload would have emptied the cache and made this test meaningless.
    expect(pageLoads).toBe(0);
  });
});

test.describe("users API access", () => {
  test("an agent has no Users link and is refused by the users API", async ({
    page,
    createUser,
  }) => {
    const agent = createUser({ role: Roles.AGENT });
    await signIn(page, agent);
    // The nav depends on the session, so wait until the agent's session is shown.
    await expect(page.getByRole("heading", { name: `Welcome, ${agent.name}` })).toBeVisible();
    await expect(usersNavLink(page)).toBeHidden();

    const response = await page.request.get("/api/users");

    expect(response.status()).toBe(FORBIDDEN);
    expect(await response.json()).toEqual({ error: "Forbidden" });
  });

  test("the users API refuses a request without a session", async ({ request }) => {
    const response = await request.get("/api/users");

    expect(response.status()).toBe(UNAUTHORIZED);
    expect(await response.json()).toEqual({ error: "Unauthorized" });
  });

  test("the users API returns only the listed fields for each user", async ({
    page,
    createUser,
  }) => {
    const agent = createUser();
    await signInAsAdmin(page);

    const response = await page.request.get("/api/users");

    expect(response.ok()).toBe(true);
    const body = (await response.json()) as { users: ListedUser[] };
    expect(Object.keys(body)).toEqual(["users"]);
    expect(body.users.map((user) => user.id)).toContain(agent.id);
    for (const user of body.users) {
      expect(Object.keys(user).sort()).toEqual(
        ["createdAt", "email", "id", "isActive", "name", "role"],
      );
    }
  });
});
