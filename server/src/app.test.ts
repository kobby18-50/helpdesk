import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { ReasonPhrases, StatusCodes } from "http-status-codes";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createApp } from "./app";
import { prisma } from "./db";

let server: Server;
let baseUrl: string;
const testEmail = `signup-${Date.now()}@example.com`;

beforeAll(async () => {
  server = createApp().listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const { port } = server.address() as AddressInfo;
  baseUrl = `http://localhost:${port}`;
});

afterAll(async () => {
  // Cascades to the user's sessions and accounts.
  await prisma.user.deleteMany({ where: { email: testEmail } });
  server.close();
});

describe("API", () => {
  test("GET /api/health returns ok", async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(StatusCodes.OK);
    const body = (await res.json()) as { status: string };
    expect(body.status).toBe("ok");
  });

  test("unknown API route returns 404 JSON", async () => {
    const res = await fetch(`${baseUrl}/api/does-not-exist`);
    expect(res.status).toBe(StatusCodes.NOT_FOUND);
    expect(await res.json()).toEqual({ error: ReasonPhrases.NOT_FOUND });
  });
});

describe("Auth", () => {
  test("GET /api/auth/ok returns ok", async () => {
    const res = await fetch(`${baseUrl}/api/auth/ok`);
    expect(res.status).toBe(StatusCodes.OK);
    expect(await res.json()).toEqual({ ok: true });
  });

  test("sign up, get session, sign out", async () => {
    const signUp = await fetch(`${baseUrl}/api/auth/sign-up/email`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Test",
        email: testEmail,
        password: "password1234",
      }),
    });
    expect(signUp.status).toBe(StatusCodes.OK);
    const setCookie = signUp.headers.getSetCookie();
    expect(setCookie.length).toBeGreaterThan(0);
    const cookie = setCookie.map((c) => c.split(";")[0]).join("; ");

    const session = await fetch(`${baseUrl}/api/auth/get-session`, {
      headers: { cookie },
    });
    expect(session.status).toBe(StatusCodes.OK);
    const sessionBody = (await session.json()) as { user: { email: string } };
    expect(sessionBody.user.email).toBe(testEmail);

    const signOut = await fetch(`${baseUrl}/api/auth/sign-out`, {
      method: "POST",
      headers: { cookie },
    });
    expect(signOut.status).toBe(StatusCodes.OK);

    const after = await fetch(`${baseUrl}/api/auth/get-session`, {
      headers: { cookie },
    });
    expect(await after.json()).toBeNull();
  });

  test("GET /api/auth/get-session without a cookie returns null", async () => {
    const res = await fetch(`${baseUrl}/api/auth/get-session`);
    expect(res.status).toBe(StatusCodes.OK);
    expect(await res.json()).toBeNull();
  });
});
