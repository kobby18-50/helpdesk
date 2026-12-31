// Helpers shared by the server tests (not imported by app code).
import axios from "axios";
import type { Express } from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

/** HTTP client for tests. Never rejects on a status code, so tests can assert on 4xx/5xx responses. */
export const http = axios.create({ validateStatus: () => true });

/** Starts the app on a random free port. */
export async function startServer(app: Express): Promise<{ server: Server; baseUrl: string }> {
  const server = app.listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const { port } = server.address() as AddressInfo;
  return { server, baseUrl: `http://localhost:${port}` };
}

/** Signs in with email/password; returns the response and a Cookie header value. */
export async function signIn(baseUrl: string, email: string, password: string) {
  const res = await http.post(`${baseUrl}/api/auth/sign-in/email`, { email, password });
  const cookie = (res.headers["set-cookie"] ?? [])
    .map((c) => c.split(";")[0])
    .join("; ");
  return { res, cookie };
}

/** A unique, valid email for a throwaway test user. */
export function testEmail(label: string) {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
}
