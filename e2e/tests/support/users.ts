import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";

// Test-only user management through server/scripts/e2e-users.ts (`bun run e2e:users`),
// which refuses to run outside NODE_ENV=test. Replace with the real user-management API
// once it exists.
const SERVER_DIR = fileURLToPath(new URL("../../../server/", import.meta.url));

export type Role = "ADMIN" | "AGENT";

export type TestUser = {
  id: string;
  name: string;
  /** As stored (lowercased by createUserWithPassword). */
  email: string;
  password: string;
  role: Role;
};

type Command =
  | { action: "create"; name: string; email: string; password: string; role?: Role }
  | { action: "deactivate" | "reactivate" | "revokeSessions" | "delete"; userId: string }
  | { action: "setPassword"; userId: string; password: string };

function runUsersScript(command: Command): unknown {
  // Run through a shell: on Windows `bun` may be a .cmd shim, which only resolves there.
  const result = spawnSync("bun run e2e:users", {
    cwd: SERVER_DIR,
    input: JSON.stringify(command),
    encoding: "utf8",
    shell: true,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`e2e:users ${command.action} failed: ${result.stderr.trim()}`);
  }
  const lastLine = result.stdout.trim().split(/\r?\n/).at(-1) ?? "";
  return JSON.parse(lastLine);
}

/** A unique, password-valid secret for a test user. */
export function uniquePassword() {
  return `pw-${randomUUID()}`;
}

export function createUser(options: { role?: Role; email?: string } = {}): TestUser {
  const suffix = randomUUID();
  const role = options.role ?? "AGENT";
  const name = `E2E ${role.toLowerCase()} ${suffix.slice(0, 8)}`;
  const email = options.email ?? `e2e-${suffix}@example.com`;
  const password = uniquePassword();
  const created = runUsersScript({ action: "create", name, email, password, role }) as {
    id: string;
    email: string;
  };
  return { id: created.id, name, email: created.email, password, role };
}

export function deleteUser(userId: string) {
  runUsersScript({ action: "delete", userId });
}

export function deactivateUser(userId: string) {
  runUsersScript({ action: "deactivate", userId });
}

export function reactivateUser(userId: string) {
  runUsersScript({ action: "reactivate", userId });
}

export function revokeSessions(userId: string) {
  runUsersScript({ action: "revokeSessions", userId });
}

export function setPassword(userId: string, password: string) {
  runUsersScript({ action: "setPassword", userId, password });
}
