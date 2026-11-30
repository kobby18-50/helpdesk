import { auth } from "./auth";

const MIN_PASSWORD_LENGTH = 8;

export type Role = "ADMIN" | "AGENT";

/**
 * Creates a user with an email/password (credential) account, bypassing the
 * public sign-up endpoint (which is disabled). Used by the admin seed and tests.
 */
export async function createUserWithPassword(input: {
  name: string;
  email: string;
  password: string;
  role?: Role;
}) {
  if (input.password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`);
  }

  const ctx = await auth.$context;
  const user = await ctx.internalAdapter.createUser(
    {
      name: input.name,
      // Better Auth lowercases emails on sign-in, so store them lowercased.
      email: input.email.toLowerCase(),
      emailVerified: false,
      role: input.role ?? "AGENT",
    },
    { method: "admin" },
  );
  await ctx.internalAdapter.linkAccount({
    userId: user.id,
    providerId: "credential",
    accountId: user.id,
    password: await ctx.password.hash(input.password),
  });
  return user;
}
