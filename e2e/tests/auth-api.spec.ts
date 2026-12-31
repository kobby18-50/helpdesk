import { Roles } from "core";
import { signIn } from "./support/auth";
import { expect, test } from "./support/fixtures";

// Better Auth checks Origin on cookie-carrying requests, so send the client's origin as the
// browser would.
function originHeader(baseURL: string | undefined) {
  if (!baseURL) throw new Error("baseURL must be configured");
  return { Origin: new URL(baseURL).origin };
}

test.describe("disabled auth endpoints", () => {
  test("public sign-up is rejected and creates no account", async ({ request, baseURL }) => {
    const email = `signup-${crypto.randomUUID()}@example.com`;
    const password = `pw-${crypto.randomUUID()}`;

    const response = await request.post("/api/auth/sign-up/email", {
      headers: originHeader(baseURL),
      data: { name: "Self Signup", email, password },
    });

    expect(response.ok()).toBe(false);
    expect((await response.json()).code).toBe("EMAIL_PASSWORD_SIGN_UP_DISABLED");

    // The rejected sign-up must not have created a usable account.
    const signInResponse = await request.post("/api/auth/sign-in/email", {
      headers: originHeader(baseURL),
      data: { email, password },
    });
    expect(signInResponse.ok()).toBe(false);
  });

  test("a signed-in agent cannot make themselves admin through update-user", async ({
    page,
    baseURL,
    createUser,
  }) => {
    const agent = createUser({ role: Roles.AGENT });
    await signIn(page, agent);

    const response = await page.request.post("/api/auth/update-user", {
      headers: originHeader(baseURL),
      data: { role: Roles.ADMIN, isActive: true, name: "Renamed" },
    });

    expect(response.ok()).toBe(false);
    const session = await page.request.get("/api/auth/get-session");
    expect(session.ok()).toBe(true);
    const body = (await session.json()) as { user: { role: string; name: string } };
    expect(body.user.role).toBe(Roles.AGENT);
    expect(body.user.name).toBe(agent.name);

    await page.reload();
    await expect(page.getByRole("link", { name: "Users" })).toBeHidden();
  });

  test("get-session returns no session without a cookie", async ({ request }) => {
    const response = await request.get("/api/auth/get-session");

    expect(response.ok()).toBe(true);
    expect(await response.json()).toBeNull();
  });

  test("a forged session cookie is not accepted", async ({ request }) => {
    const response = await request.get("/api/auth/get-session", {
      headers: { Cookie: `better-auth.session_token=${crypto.randomUUID()}` },
    });

    expect(response.ok()).toBe(true);
    expect(await response.json()).toBeNull();
  });
});
