import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { ReasonPhrases, StatusCodes } from "http-status-codes";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createApp } from "./app";

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  server = createApp().listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const { port } = server.address() as AddressInfo;
  baseUrl = `http://localhost:${port}`;
});

afterAll(() => {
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
