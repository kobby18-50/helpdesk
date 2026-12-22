import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { toNodeHandler } from "better-auth/node";
import express from "express";
import { StatusCodes } from "http-status-codes";
import type { Server } from "node:http";
import { ZodError } from "zod";
import { prisma } from "../db";
import { env } from "../env";
import { signIn, startServer, testEmail } from "../test-utils";
import { auth } from "./auth";
import { requireAdmin, requireAuth } from "./require-auth";
import {
  createUserWithPassword,
  deactivateUser,
  reactivateUser,
  setUserPassword,
} from "./users";

const password = "password1234";
const createdEmails: string[] = [];

async function createTestUser(label: string, role: "ADMIN" | "AGENT" = "AGENT") {
  const email = testEmail(label);
  createdEmails.push(email);
  const user = await createUserWithPassword({ name: label, email, password, role });
  return { ...user, email };
}

// A minimal app with Better Auth and two protected routes, to exercise the middleware.
function createTestApp() {
  const app = express();
  app.all("/api/auth/*splat", toNodeHandler(auth));
  app.get("/api/me", requireAuth, (_req, res) => {
    res.json({ email: res.locals.auth.user.email });
  });
  app.get("/api/admin-only", requireAuth, requireAdmin, (_req, res) => {
    res.json({ ok: true });
  });
  return app;
}

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  ({ server, baseUrl } = await startServer(createTestApp()));
});

afterAll(async () => {
  // Cascades to the users' sessions and accounts.
  await prisma.user.deleteMany({ where: { email: { in: createdEmails } } });
  server.close();
});

describe("requireAuth / requireAdmin", () => {
  test("no session -> 401", async () => {
    const res = await fetch(`${baseUrl}/api/me`);
    expect(res.status).toBe(StatusCodes.UNAUTHORIZED);
    expect(await res.json()).toEqual({ error: "Unauthorized" });
  });

  test("agent is signed in but not an admin -> 403 on admin route", async () => {
    const agent = await createTestUser("mw-agent");
    const { cookie } = await signIn(baseUrl, agent.email, password);

    const me = await fetch(`${baseUrl}/api/me`, { headers: { cookie } });
    expect(me.status).toBe(StatusCodes.OK);
    expect(await me.json()).toEqual({ email: agent.email });

    const admin = await fetch(`${baseUrl}/api/admin-only`, { headers: { cookie } });
    expect(admin.status).toBe(StatusCodes.FORBIDDEN);
  });

  test("admin -> 200 on admin route", async () => {
    const admin = await createTestUser("mw-admin", "ADMIN");
    const { cookie } = await signIn(baseUrl, admin.email, password);
    const res = await fetch(`${baseUrl}/api/admin-only`, { headers: { cookie } });
    expect(res.status).toBe(StatusCodes.OK);
  });

  test("session of a user deactivated without deleting sessions -> 403", async () => {
    const agent = await createTestUser("mw-inactive");
    const { cookie } = await signIn(baseUrl, agent.email, password);
    // Simulate a deactivation that forgot to delete sessions.
    await prisma.user.update({ where: { id: agent.id }, data: { isActive: false } });
    const res = await fetch(`${baseUrl}/api/me`, { headers: { cookie } });
    expect(res.status).toBe(StatusCodes.FORBIDDEN);
  });
});

describe("deactivation", () => {
  test("deactivateUser signs the user out and blocks sign-in; reactivateUser restores it", async () => {
    const agent = await createTestUser("deactivate");
    const { cookie } = await signIn(baseUrl, agent.email, password);

    await deactivateUser(agent.id);

    const session = await fetch(`${baseUrl}/api/auth/get-session`, { headers: { cookie } });
    expect(await session.json()).toBeNull();

    const blocked = await signIn(baseUrl, agent.email, password);
    expect(blocked.res.status).toBe(StatusCodes.FORBIDDEN);
    expect(((await blocked.res.json()) as { code: string }).code).toBe("USER_INACTIVE");

    await reactivateUser(agent.id);
    const allowed = await signIn(baseUrl, agent.email, password);
    expect(allowed.res.status).toBe(StatusCodes.OK);
  });

  test("an inactive user with a wrong password gets the normal invalid-credentials error", async () => {
    const agent = await createTestUser("inactive-wrong-pw");
    await deactivateUser(agent.id);
    const { res } = await signIn(baseUrl, agent.email, "wrong-password");
    expect(res.status).toBe(StatusCodes.UNAUTHORIZED);
  });
});

describe("setUserPassword", () => {
  test("changes the password and signs the user out everywhere", async () => {
    const agent = await createTestUser("reset-pw");
    const { cookie } = await signIn(baseUrl, agent.email, password);

    await setUserPassword(agent.id, "new-password-5678");

    const session = await fetch(`${baseUrl}/api/auth/get-session`, { headers: { cookie } });
    expect(await session.json()).toBeNull();
    expect((await signIn(baseUrl, agent.email, password)).res.status).toBe(StatusCodes.UNAUTHORIZED);
    expect((await signIn(baseUrl, agent.email, "new-password-5678")).res.status).toBe(StatusCodes.OK);
  });

  test("rejects a too-short password", async () => {
    const agent = await createTestUser("reset-short");
    await expect(setUserPassword(agent.id, "short")).rejects.toBeInstanceOf(ZodError);
  });
});

describe("createUserWithPassword validation", () => {
  test("rejects short and over-long passwords and invalid emails", async () => {
    const email = testEmail("invalid");
    createdEmails.push(email);
    await expect(createUserWithPassword({ name: "X", email, password: "short" })).rejects.toBeInstanceOf(
      ZodError,
    );
    await expect(
      createUserWithPassword({ name: "X", email, password: "a".repeat(129) }),
    ).rejects.toBeInstanceOf(ZodError);
    await expect(
      createUserWithPassword({ name: "X", email: "not-an-email", password }),
    ).rejects.toBeInstanceOf(ZodError);
    expect(await prisma.user.findUnique({ where: { email } })).toBeNull();
  });

  test("normalises the email to lowercase", async () => {
    const email = testEmail("MixedCase");
    createdEmails.push(email.toLowerCase());
    const user = await createUserWithPassword({ name: "Mixed", email: email.toUpperCase(), password });
    expect(user.email).toBe(email.toLowerCase());
  });
});

describe("Better Auth endpoints", () => {
  test("update-user is disabled, so users can't edit their own profile", async () => {
    const agent = await createTestUser("update-user");
    const { cookie } = await signIn(baseUrl, agent.email, password);
    const res = await fetch(`${baseUrl}/api/auth/update-user`, {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie, origin: env.CLIENT_URL },
      body: JSON.stringify({ name: "Hacked" }),
    });
    expect(res.status).toBe(StatusCodes.NOT_FOUND);
    const user = await prisma.user.findUnique({ where: { id: agent.id } });
    expect(user?.name).toBe("update-user");
  });
});
