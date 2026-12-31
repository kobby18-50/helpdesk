import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { ReasonPhrases, StatusCodes } from "http-status-codes";
import type { Server } from "node:http";
import { Roles } from "core";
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
  await createUserWithPassword({ name: "List Admin", email: adminEmail, password, role: Roles.ADMIN });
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
      { name: "List Admin", email: adminEmail, role: Roles.ADMIN, isActive: true },
      { name: "List Agent", email: agentEmail, role: Roles.AGENT, isActive: true },
      { name: "List Inactive", email: inactiveEmail, role: Roles.AGENT, isActive: false },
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

describe("POST /api/users", () => {
  const createdEmails: string[] = [];

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: { in: createdEmails } } });
  });

  /** Valid input with a unique email, which is cleaned up afterwards. */
  function newUser() {
    const email = testEmail("create");
    createdEmails.push(email);
    return { name: "New User", email, password };
  }

  async function createAs(signInEmail: string, body?: unknown) {
    const { cookie } = await signIn(baseUrl, signInEmail, password);
    return http.post(`${baseUrl}/api/users`, body, { headers: { cookie } });
  }

  const findUser = (email: string) => prisma.user.findUnique({ where: { email } });

  test("no session -> 401 and no user", async () => {
    const input = newUser();
    const res = await http.post(`${baseUrl}/api/users`, input);
    expect(res.status).toBe(StatusCodes.UNAUTHORIZED);
    expect(await findUser(input.email)).toBeNull();
  });

  test("agent -> 403 and no user", async () => {
    const input = newUser();
    const res = await createAs(agentEmail, input);
    expect(res.status).toBe(StatusCodes.FORBIDDEN);
    expect(await findUser(input.email)).toBeNull();
  });

  test("admin creates an active agent who can sign in", async () => {
    const input = newUser();
    const res = await createAs(adminEmail, {
      ...input,
      name: "  New User  ",
      email: input.email.toUpperCase(),
    });
    expect(res.status).toBe(StatusCodes.CREATED);
    // toEqual, so any extra field (such as a password hash) fails the test.
    expect(res.data).toEqual({
      user: {
        id: expect.any(String),
        name: "New User",
        email: input.email,
        role: Roles.AGENT,
        isActive: true,
        createdAt: expect.any(String),
      },
    });
    const { res: signInRes } = await signIn(baseUrl, input.email, password);
    expect(signInRes.status).toBe(StatusCodes.OK);
  });

  test("ignores role and isActive in the body", async () => {
    const input = newUser();
    const res = await createAs(adminEmail, { ...input, role: Roles.ADMIN, isActive: false });
    expect(res.status).toBe(StatusCodes.CREATED);
    expect(await findUser(input.email)).toMatchObject({ role: Roles.AGENT, isActive: true });
  });

  test.each([
    ["short name", { name: "Al" }, "Name must be at least 3 characters."],
    ["name padded with spaces", { name: " A " }, "Name must be at least 3 characters."],
    ["invalid email", { email: "not-an-email" }, "Enter a valid email address."],
    ["short password", { password: "1234567" }, "Password must be at least 8 characters."],
  ])("%s -> 400 and no user", async (_label, override, error) => {
    const input = newUser();
    const res = await createAs(adminEmail, { ...input, ...override });
    expect(res.status).toBe(StatusCodes.BAD_REQUEST);
    expect(res.data).toEqual({ error });
    expect(await findUser(input.email)).toBeNull();
  });

  test("missing body -> 400", async () => {
    const res = await createAs(adminEmail);
    expect(res.status).toBe(StatusCodes.BAD_REQUEST);
    expect(res.data).toEqual({ error: expect.any(String) });
  });

  test("duplicate email in a different case -> 409, existing user unchanged", async () => {
    const res = await createAs(adminEmail, {
      name: "Duplicate",
      email: agentEmail.toUpperCase(),
      password,
    });
    expect(res.status).toBe(StatusCodes.CONFLICT);
    expect(res.data).toEqual({ error: "A user with this email already exists." });
    expect(await findUser(agentEmail)).toMatchObject({ name: "List Agent" });
  });
});
