import { z } from "zod";
import { prisma } from "../db";
import { auth, MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "./auth";

export type Role = "ADMIN" | "AGENT";

export const passwordSchema = z
  .string()
  .min(MIN_PASSWORD_LENGTH, `Password must be at least ${MIN_PASSWORD_LENGTH} characters`)
  .max(MAX_PASSWORD_LENGTH, `Password must be at most ${MAX_PASSWORD_LENGTH} characters`);

export const newUserSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  // Better Auth lowercases emails on sign-in, so store them lowercased.
  email: z.email("Invalid email address").trim().toLowerCase(),
  password: passwordSchema,
  role: z.enum(["ADMIN", "AGENT"]).default("AGENT"),
});

export type NewUser = z.input<typeof newUserSchema>;

/**
 * Creates a user with an email/password (credential) account, bypassing the
 * public sign-up endpoint (which is disabled). Used by the admin seed, tests and
 * admin user management. Throws a ZodError for invalid input.
 */
export async function createUserWithPassword(input: NewUser) {
  const { name, email, password, role } = newUserSchema.parse(input);

  const ctx = await auth.$context;
  // Hash first so a hashing failure can't leave a half-created user.
  const hash = await ctx.password.hash(password);
  const user = await ctx.internalAdapter.createUser(
    { name, email, emailVerified: false, role, isActive: true },
    { method: "admin" },
  );
  try {
    await ctx.internalAdapter.linkAccount({
      userId: user.id,
      providerId: "credential",
      accountId: user.id,
      password: hash,
    });
  } catch (err) {
    // Without a credential account the user could never sign in - remove it.
    await prisma.user.delete({ where: { id: user.id } });
    throw err;
  }
  return user;
}

/** Signs the user out everywhere by deleting all their session rows. */
export async function revokeUserSessions(userId: string) {
  await prisma.session.deleteMany({ where: { userId } });
}

/**
 * Deactivates a user and signs them out immediately. Sign-in is then refused by the
 * session hook in lib/auth.ts, and requireAuth rejects any request that slips through.
 */
export async function deactivateUser(userId: string) {
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { isActive: false } }),
    prisma.session.deleteMany({ where: { userId } }),
  ]);
}

export async function reactivateUser(userId: string) {
  await prisma.user.update({ where: { id: userId }, data: { isActive: true } });
}

/** Sets a new password (admin reset) and signs the user out of every session. */
export async function setUserPassword(userId: string, password: string) {
  const ctx = await auth.$context;
  const hash = await ctx.password.hash(passwordSchema.parse(password));
  await ctx.internalAdapter.updatePassword(userId, hash);
  await revokeUserSessions(userId);
}
