import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { ReasonPhrases, StatusCodes } from "http-status-codes";
import type { Server } from "node:http";
import { createApp } from "../app";
import { prisma } from "../db";
import { createUserWithPassword, deactivateUser } from "../lib/users";
import { http, signIn, startServer, testEmail } from "../test-utils";

const password = "password1234";
const adminEmail = testEmail("list-admin");
const agentEmail = testEmail("list-agent");
const inactiveEmail = testEmail("list-inactive");

type ListedUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  createdAt: string;
};

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  await createUserWithPassword({ name: "List Admin", email: adminEmail, password, role: "ADMIN" });
  await createUserWithPassword({ name: "List Agent", email: agentEmail, password });
  const inactive = await createUserWithPassword({
    name: "List Inactive",
    email: inactiveEmail,
    password,
  });
  await deactivateUser(inactive.id);
  ({ server, baseUrl } = await startServer(createApp()));
});

afterAll(async () => {
  // Cascades to the users' sessions and accounts.
  await prisma.user.deleteMany({
    where: { email: { in: [adminEmail, agentEmail, inactiveEmail] } },
  });
  server.close();
});

async function listUsersAs(email: string) {
  const { cookie } = await signIn(baseUrl, email, password);
  return http.get(`${baseUrl}/api/users`, { headers: { cookie } });
}

describe("GET /api/users", () => {
  test("no session -> 401", async () => {
    const res = await http.get(`${baseUrl}/api/users`);
    expect(res.status).toBe(StatusCodes.UNAUTHORIZED);
    expect(res.data).toEqual({ error: ReasonPhrases.UNAUTHORIZED });
  });

  test("agent -> 403 without any user data", async () => {
    const res = await listUsersAs(agentEmail);
    expect(res.status).toBe(StatusCodes.FORBIDDEN);
    expect(res.data).toEqual({ error: ReasonPhrases.FORBIDDEN });
  });

  test("admin gets active and inactive users, ordered by name", async () => {
    const res = await listUsersAs(adminEmail);
    expect(res.status).toBe(StatusCodes.OK);
    const { users } = res.data as { users: ListedUser[] };

    const created = users.filter((u) => [adminEmail, agentEmail, inactiveEmail].includes(u.email));
    expect(created).toMatchObject([
      { name: "List Admin", email: adminEmail, role: "ADMIN", isActive: true },
      { name: "List Agent", email: agentEmail, role: "AGENT", isActive: true },
      { name: "List Inactive", email: inactiveEmail, role: "AGENT", isActive: false },
    ]);
  });

  test("returns only the public fields", async () => {
    const res = await listUsersAs(adminEmail);
    const { users } = res.data as { users: ListedUser[] };
    expect(users.length).toBeGreaterThan(0);
    for (const user of users) {
      expect(Object.keys(user).sort()).toEqual(
        ["createdAt", "email", "id", "isActive", "name", "role"],
      );
    }
  });
});
