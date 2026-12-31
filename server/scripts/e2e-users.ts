// Test-only user management for the Playwright suite, which has no user-management API
// to call yet. Reads one JSON command on stdin and writes one JSON result line on stdout:
//
//   {"action":"create","name":"...","email":"...","password":"...","role":"agent"}
//     -> {"id":"...","email":"..."}
//   {"action":"deactivate" | "reactivate" | "revokeSessions" | "delete","userId":"..."}
//   {"action":"setPassword","userId":"...","password":"..."}
//     -> {"ok":true}
//
// Run from server/ with NODE_ENV=test (`bun run e2e:users`), so Bun loads .env.test and
// env.ts only accepts a *_test database. Uses the helpers in src/lib/users.ts, never raw
// account/session writes.
import { Roles } from "core";
import { z } from "zod";

if (process.env.NODE_ENV !== "test") {
  console.error("e2e-users only runs with NODE_ENV=test (against the *_test database).");
  process.exit(1);
}

// Imported after the guard so nothing connects to a database outside the test setup.
const { prisma } = await import("../src/db");
const users = await import("../src/lib/users");

const commandSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create"),
    name: z.string(),
    email: z.string(),
    password: z.string(),
    role: z.enum(Roles).optional(),
  }),
  z.object({
    action: z.enum(["deactivate", "reactivate", "revokeSessions", "delete"]),
    userId: z.string(),
  }),
  z.object({ action: z.literal("setPassword"), userId: z.string(), password: z.string() }),
]);

async function run(): Promise<unknown> {
  const command = commandSchema.parse(JSON.parse(await Bun.stdin.text()));
  switch (command.action) {
    case "create": {
      const { action: _, ...input } = command;
      const user = await users.createUserWithPassword(input);
      return { id: user.id, email: user.email };
    }
    case "deactivate":
      await users.deactivateUser(command.userId);
      break;
    case "reactivate":
      await users.reactivateUser(command.userId);
      break;
    case "revokeSessions":
      await users.revokeUserSessions(command.userId);
      break;
    case "delete":
      // Cascades to the user's sessions and accounts.
      await prisma.user.delete({ where: { id: command.userId } });
      break;
    case "setPassword":
      await users.setUserPassword(command.userId, command.password);
      break;
  }
  return { ok: true };
}

try {
  console.log(JSON.stringify(await run()));
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
