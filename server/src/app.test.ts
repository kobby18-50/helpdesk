import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { ReasonPhrases, StatusCodes } from "http-status-codes";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createApp } from "./app";
import { prisma } from "./db";
import { createUserWithPassword } from "./lib/users";
import { http } from "./test-utils";

let server: Server;
let baseUrl: string;
const testEmail = `auth-test-${Date.now()}@example.com`;
const testPassword = "password1234";

beforeAll(async () => {
  // Public sign-up is disabled, so create the test user directly.
  await createUserWithPassword({ name: "Test", email: testEmail, password: testPassword });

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
    const res = await http.get(`${baseUrl}/api/health`);
    expect(res.status).toBe(StatusCodes.OK);
    const body = res.data as { status: string };
    expect(body.status).toBe("ok");
  });

  test("unknown API route returns 404 JSON", async () => {
    const res = await http.get(`${baseUrl}/api/does-not-exist`);
    expect(res.status).toBe(StatusCodes.NOT_FOUND);
    expect(res.data).toEqual({ error: ReasonPhrases.NOT_FOUND });
  });
});

describe("Auth", () => {
  test("GET /api/auth/ok returns ok", async () => {
    const res = await http.get(`${baseUrl}/api/auth/ok`);
    expect(res.status).toBe(StatusCodes.OK);
    expect(res.data).toEqual({ ok: true });
  });

  test("public sign-up is disabled", async () => {
    const res = await http.post(`${baseUrl}/api/auth/sign-up/email`, {
      name: "Someone",
      email: `signup-${Date.now()}@example.com`,
      password: "password1234",
    });
    expect(res.status).toBe(StatusCodes.BAD_REQUEST);
    const body = res.data as { code: string };
    expect(body.code).toBe("EMAIL_PASSWORD_SIGN_UP_DISABLED");
  });

  test("sign-in with a wrong password is rejected", async () => {
    const res = await http.post(`${baseUrl}/api/auth/sign-in/email`, { email: testEmail, password: "wrong-password" });
    expect(res.status).toBe(StatusCodes.UNAUTHORIZED);
  });

  test("sign in, get session, sign out", async () => {
    const signIn = await http.post(`${baseUrl}/api/auth/sign-in/email`, { email: testEmail, password: testPassword });
    expect(signIn.status).toBe(StatusCodes.OK);
    const setCookie = signIn.headers["set-cookie"] ?? [];
    expect(setCookie.length).toBeGreaterThan(0);
    const cookie = setCookie.map((c) => c.split(";")[0]).join("; ");

    const session = await http.get(`${baseUrl}/api/auth/get-session`, {
      headers: { cookie },
    });
    expect(session.status).toBe(StatusCodes.OK);
    const sessionBody = session.data as { user: { email: string } };
    expect(sessionBody.user.email).toBe(testEmail);

    const signOut = await http.post(`${baseUrl}/api/auth/sign-out`, undefined, {
      headers: { cookie },
    });
    expect(signOut.status).toBe(StatusCodes.OK);

    const after = await http.get(`${baseUrl}/api/auth/get-session`, {
      headers: { cookie },
    });
    expect(after.data).toBeNull();
  });

  test("GET /api/auth/get-session without a cookie returns null", async () => {
    const res = await http.get(`${baseUrl}/api/auth/get-session`);
    expect(res.status).toBe(StatusCodes.OK);
    expect(res.data).toBeNull();
  });
});
