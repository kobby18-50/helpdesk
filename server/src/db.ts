import { PrismaPg } from "@prisma/adapter-pg";
import { env } from "./env";
import { PrismaClient } from "./generated/prisma/client";

const adapter = new PrismaPg({ connectionString: env.DATABASE_URL });

export const prisma = new PrismaClient({ adapter });

/** Fails fast at startup if the database is unreachable. */
export async function checkDatabaseConnection() {
  await prisma.$queryRaw`SELECT 1`;
}
