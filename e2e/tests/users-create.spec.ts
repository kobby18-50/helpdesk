import type { Locator, Page } from "@playwright/test";
import { signIn, signInAsAdmin } from "./support/auth";
import { expect, type NewUserDetails, test } from "./support/fixtures";

function usersNavLink(page: Page) {
  return page.getByRole("link", { name: "Users" });
}

/** The table row for a user, found by their unique email. */
function userRow(page: Page, email: string) {
  return page
    .getByRole("row")
    .filter({ has: page.getByRole("cell", { name: email, exact: true }) });
}

/** Signs in as the admin, goes to the users page and opens the "New user" dialog. */
async function openNewUserDialog(page: Page) {
  await signInAsAdmin(page);
  await usersNavLink(page).click();
  await page.getByRole("button", { name: "New user" }).click();
  const dialog = page.getByRole("dialog", { name: "New user" });
  await expect(dialog).toBeVisible();
  return dialog;
}

async function submitNewUser(dialog: Locator, details: NewUserDetails) {
  await dialog.getByLabel("Name").fill(details.name);
  await dialog.getByLabel("Email").fill(details.email);
  await dialog.getByLabel("Password").fill(details.password);
  await dialog.getByRole("button", { name: "Create user" }).click();
}

test.describe("creating a user", () => {
  test("an admin creates an active agent, who can then sign in without admin access", async ({
    page,
    newUserDetails,
  }) => {
    const newUser = newUserDetails();
    const dialog = await openNewUserDialog(page);

    await submitNewUser(dialog, newUser);

    await expect(dialog).toBeHidden();
    const cells = userRow(page, newUser.email).getByRole("cell");
    await expect(cells.nth(0)).toHaveText(newUser.name);
    await expect(cells.nth(2)).toHaveText("Agent");
    await expect(cells.nth(3)).toHaveText("Active");

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await signIn(page, newUser);
    // The nav depends on the session, so wait until the new user's session is shown.
    await expect(page.getByRole("heading", { name: `Welcome, ${newUser.name}` })).toBeVisible();
    await expect(usersNavLink(page)).toBeHidden();
  });

  test("invalid details show an error on each field and send no request", async ({ page }) => {
    const dialog = await openNewUserDialog(page);
    let createRequests = 0;
    page.on("request", (request) => {
      if (request.method() === "POST" && new URL(request.url()).pathname === "/api/users") {
        createRequests += 1;
      }
    });

    await submitNewUser(dialog, { name: "Al", email: "not-an-email", password: "short12" });

    await expect(dialog.getByText("Name must be at least 3 characters.")).toBeVisible();
    await expect(dialog.getByText("Enter a valid email address.")).toBeVisible();
    await expect(dialog.getByText("Password must be at least 8 characters.")).toBeVisible();
    await expect(dialog).toBeVisible();
    expect(createRequests).toBe(0);
  });

  test("a duplicate email shows an error on the field, and an unused email then succeeds", async ({
    page,
    createUser,
    newUserDetails,
  }) => {
    const existing = createUser();
    const newUser = newUserDetails();
    const dialog = await openNewUserDialog(page);

    await submitNewUser(dialog, { ...newUser, email: existing.email });

    const emailField = dialog.getByRole("group").filter({ has: page.getByLabel("Email") });
    await expect(emailField).toContainText("A user with this email already exists.");
    await expect(dialog.getByLabel("Email")).toHaveAttribute("aria-invalid", "true");

    // Only the email is changed: the other values must have been kept.
    await dialog.getByLabel("Email").fill(newUser.email);
    await dialog.getByRole("button", { name: "Create user" }).click();

    await expect(dialog).toBeHidden();
    await expect(userRow(page, newUser.email).getByRole("cell").first()).toHaveText(newUser.name);
  });
});
