import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError } from "better-auth/api";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH, Roles } from "core";
import { prisma } from "../db";
import { env } from "../env";

// Sessions are stored as rows in PostgreSQL (no secondary storage, no cookie cache),
// so every request is validated against the database.
export const auth = betterAuth({
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    // Users are created by admins, never through public sign-up.
    disableSignUp: true,
    minPasswordLength: MIN_PASSWORD_LENGTH,
    maxPasswordLength: MAX_PASSWORD_LENGTH,
  },
  user: {
    additionalFields: {
      role: {
        type: [Roles.ADMIN, Roles.AGENT],
        required: false,
        defaultValue: Roles.AGENT,
        input: false, // server-owned: never settable through the API
      },
      isActive: {
        type: "boolean",
        required: false,
        defaultValue: true,
        input: false, // only admins change this, through /api/users
      },
    },
  },
  session: {
    // Idle sessions expire after 12 hours; activity extends them at most once an hour.
    expiresIn: 60 * 60 * 12,
    updateAge: 60 * 60,
  },
  databaseHooks: {
    session: {
      create: {
        // Runs after the password check, so it only blocks valid credentials of an
        // inactive user. Deactivation also deletes existing sessions (lib/users.ts).
        before: async (session) => {
          const user = await prisma.user.findUnique({
            where: { id: session.userId },
            select: { isActive: true },
          });
          if (!user?.isActive) {
            throw APIError.from("FORBIDDEN", {
              code: "USER_INACTIVE",
              message: "Your account has been deactivated. Contact an administrator.",
            });
          }
        },
      },
    },
  },
  rateLimit: {
    // Production only (NODE_ENV=production, set by `bun run start`): off while developing
    // and in tests. Set explicitly rather than relying on Better Auth's default.
    enabled: env.isProduction,
    // Database storage survives restarts and is shared between server instances.
    storage: "database",
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/change-password": { window: 60, max: 5 },
    },
  },
  // Self-service profile edits are not part of this app: name changes go through admins.
  disabledPaths: ["/update-user"],
  advanced: {
    useSecureCookies: env.isProduction,
    ipAddress: {
      ipAddressHeaders: env.AUTH_IP_HEADERS,
      trustedProxies: env.AUTH_TRUSTED_PROXIES,
    },
  },
  trustedOrigins: [env.CLIENT_URL],
});

export type AuthSession = typeof auth.$Infer.Session;
