// Creates the initial admin from ADMIN_EMAIL / ADMIN_PASSWORD (+ optional ADMIN_NAME).
// Run with `bun run db:seed` (Prisma also runs it on `migrate reset`). Safe to re-run:
// an existing admin is left untouched (its password is NOT reset).
//
// If ADMIN_EMAIL belongs to an existing non-admin, the seed refuses rather than silently
// granting admin rights to an account whose password the operator doesn't know.
// Pass --promote (`bun run db:seed -- --promote`) to promote it deliberately.
import { Roles } from "core";
import { prisma } from "./db";
import { createUserWithPassword } from "./lib/users";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

async function seed() {
  const email = required("ADMIN_EMAIL").trim().toLowerCase();
  const name = process.env.ADMIN_NAME ?? "Admin";
  const promote = process.argv.includes("--promote");

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    if (existing.role === Roles.ADMIN) {
      console.log(`Admin ${email} already exists - skipping.`);
      return;
    }
    if (!promote) {
      throw new Error(
        `${email} already exists as ${existing.role}. Re-run with --promote to make it an ADMIN.`,
      );
    }
    await prisma.user.update({
      where: { id: existing.id },
      data: { role: Roles.ADMIN, isActive: true },
    });
    console.log(`Promoted existing user ${email} to ADMIN.`);
    return;
  }

  await createUserWithPassword({ name, email, password: required("ADMIN_PASSWORD"), role: Roles.ADMIN });
  console.log(`Created admin ${email}. Remove ADMIN_PASSWORD from the environment once seeded.`);
}

try {
  await seed();
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
