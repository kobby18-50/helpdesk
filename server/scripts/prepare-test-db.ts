// Prepares the test database used by `bun test` and Playwright: creates it if missing,
// applies migrations, wipes all data and seeds the admin. Run with `bun run db:test:prepare`
// (NODE_ENV=test, so Bun loads .env.test over .env).
import { SQL } from "bun";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is not set - expected it from server/.env.test");

const url = new URL(databaseUrl);
const dbName = decodeURIComponent(url.pathname.slice(1));

// Every row is deleted below, so this must never touch a real database.
if (!/^[a-z0-9_]+_test$/.test(dbName)) {
  throw new Error(
    `Refusing to prepare "${dbName}": the test database name must end in "_test" (set it in server/.env.test).`,
  );
}

// 1. Create the database if it doesn't exist (via the "postgres" maintenance database).
const maintenanceUrl = new URL(url);
maintenanceUrl.pathname = "/postgres";
const maintenance = new SQL({ url: maintenanceUrl.toString(), max: 1 });
try {
  const rows = await maintenance`SELECT 1 FROM pg_database WHERE datname = ${dbName}`;
  if (rows.length === 0) {
    // Identifiers can't be bound as parameters; dbName is validated by the regex above.
    await maintenance.unsafe(`CREATE DATABASE "${dbName}"`);
    console.log(`Created database ${dbName}.`);
  }
} finally {
  await maintenance.close();
}

/** Runs a command in server/ with this process's (test) environment; throws on failure. */
function run(cmd: string[]) {
  const result = Bun.spawnSync(cmd, {
    cwd: `${import.meta.dir}/..`,
    env: process.env,
    stdout: "inherit",
    stderr: "inherit",
  });
  if (result.exitCode !== 0) throw new Error(`Command failed (${result.exitCode}): ${cmd.join(" ")}`);
}

// 2. Apply migrations (deploy only applies existing ones; it never resets or prompts).
run(["bun", "x", "--bun", "prisma", "migrate", "deploy"]);

// 3. Wipe all data so every run starts from the same state.
const db = new SQL({ url: databaseUrl, max: 1 });
try {
  const tables: { tablename: string }[] = await db`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length > 0) {
    const list = tables.map((t) => `"public"."${t.tablename}"`).join(", ");
    await db.unsafe(`TRUNCATE ${list} RESTART IDENTITY CASCADE`);
  }
  console.log(`Cleared ${tables.length} tables in ${dbName}.`);
} finally {
  await db.close();
}

// 4. Seed the admin from ADMIN_EMAIL / ADMIN_PASSWORD in .env.test.
run(["bun", "src/seed.ts"]);
