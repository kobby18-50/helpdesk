import { defineConfig, env } from "prisma/config";

// Prisma CLI is run with `bunx --bun prisma` (see package.json scripts),
// so Bun loads server/.env automatically - no dotenv needed.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "bun src/seed.ts",
  },
  datasource: {
    url: env("DATABASE_URL"),
  },
});
