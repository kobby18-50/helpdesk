import { test as base } from "@playwright/test";
import { createUser, deleteUser, type Role, type TestUser } from "./users";

export { expect } from "@playwright/test";

type Fixtures = {
  /** Creates a user for this test; every user created is deleted after the test. */
  createUser: (options?: { role?: Role; email?: string }) => TestUser;
};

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
});
