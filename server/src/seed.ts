// Creates the initial admin from ADMIN_EMAIL / ADMIN_PASSWORD (+ optional ADMIN_NAME).
// Run with `bun run db:seed` (Prisma also runs it on `migrate reset`). Safe to re-run:
// if the user already exists it is only made sure to be an ADMIN.
import { prisma } from "./db";
import { createUserWithPassword } from "./lib/users";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

async function seed() {
  const email = required("ADMIN_EMAIL").toLowerCase();
  const password = required("ADMIN_PASSWORD");
  const name = process.env.ADMIN_NAME ?? "Admin";

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    if (existing.role !== "ADMIN") {
      await prisma.user.update({ where: { id: existing.id }, data: { role: "ADMIN" } });
      console.log(`Admin ${email} already exists - promoted to ADMIN.`);
    } else {
      console.log(`Admin ${email} already exists - skipping.`);
    }
    return;
  }

  await createUserWithPassword({ name, email, password, role: "ADMIN" });
  console.log(`Created admin ${email}.`);
}

try {
  await seed();
} finally {
  await prisma.$disconnect();
}
