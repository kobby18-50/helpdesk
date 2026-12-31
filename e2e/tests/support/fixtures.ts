import { type APIRequestContext, test as base } from "@playwright/test";
import type { Roles } from "core";
import { adminCredentials } from "./auth";
import { createUser, deleteUser, type TestUser, uniquePassword } from "./users";

export { expect } from "@playwright/test";

/** Details to type into the "New user" dialog. */
export type NewUserDetails = { name: string; email: string; password: string };

type Fixtures = {
  /** Creates a user for this test; every user created is deleted after the test. */
  createUser: (options?: { role?: Roles; email?: string }) => TestUser;
  /**
   * Returns unique details for a user the test creates through the app, without creating
   * them. Whoever has that email after the test is deleted, even if the test failed.
   */
  newUserDetails: () => NewUserDetails;
};

/** Looks users up through the API, as an admin, in a session separate from the test's. */
async function findUserIds(request: APIRequestContext, emails: string[]) {
  const signIn = await request.post("/api/auth/sign-in/email", { data: adminCredentials });
  if (!signIn.ok()) throw new Error(`Cleanup: admin sign-in failed (${signIn.status()})`);
  const response = await request.get("/api/users");
  if (!response.ok()) throw new Error(`Cleanup: listing users failed (${response.status()})`);
  const { users } = (await response.json()) as { users: { id: string; email: string }[] };
  return users.filter((user) => emails.includes(user.email)).map((user) => user.id);
}

export const test = base.extend<Fixtures>({
  createUser: async ({}, use) => {
    const created: TestUser[] = [];
    await use((options) => {
      const user = createUser(options);
      created.push(user);
      return user;
    });
    for (const user of created) deleteUser(user.id);
  },

  newUserDetails: async ({ playwright, baseURL }, use) => {
    const emails: string[] = [];
    await use(() => {
      const suffix = crypto.randomUUID();
      const email = `e2e-ui-${suffix}@example.com`;
      emails.push(email);
      return { name: `E2E created ${suffix.slice(0, 8)}`, email, password: uniquePassword() };
    });
    if (emails.length === 0) return;

    if (!baseURL) throw new Error("baseURL must be configured");
    const request = await playwright.request.newContext({
      baseURL,
      // Better Auth checks Origin, so send the client's origin as the browser would.
      extraHTTPHeaders: { Origin: new URL(baseURL).origin },
    });
    try {
      for (const id of await findUserIds(request, emails)) deleteUser(id);
    } finally {
      await request.dispose();
    }
  },
});
