// Bun loads .env automatically, so values are available on process.env.
// Validated once at startup: a misconfigured server should refuse to start rather than
// run with insecure fallbacks.
function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

/** Comma-separated list -> trimmed, non-empty entries. */
function list(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

const NODE_ENV = process.env.NODE_ENV ?? "development";
const isProduction = NODE_ENV === "production";

// In production the URLs must be set explicitly and use HTTPS: a localhost/http fallback
// would make Better Auth issue session cookies without the Secure flag.
function url(name: string, devDefault: string): string {
  const value = isProduction ? required(name) : (process.env[name] ?? devDefault);
  if (isProduction && !value.startsWith("https://")) {
    throw new Error(`${name} must be an https:// URL in production`);
  }
  return value;
}

const MIN_SECRET_LENGTH = 32;

function authSecret(): string {
  const secret = required("BETTER_AUTH_SECRET");
  if (secret.length < MIN_SECRET_LENGTH) {
    throw new Error(`BETTER_AUTH_SECRET must be at least ${MIN_SECRET_LENGTH} characters`);
  }
  if (secret.toLowerCase().startsWith("change-me")) {
    throw new Error(
      "BETTER_AUTH_SECRET is still the placeholder from .env.example - generate one with `openssl rand -base64 32`",
    );
  }
  return secret;
}

// Tests reset their database, so under NODE_ENV=test refuse anything but a *_test
// database. This catches a missing server/.env.test before dev data is touched.
function databaseUrl(): string {
  const value = required("DATABASE_URL");
  if (NODE_ENV === "test") {
    const name = decodeURIComponent(new URL(value).pathname.slice(1));
    if (!name.endsWith("_test")) {
      throw new Error(
        `NODE_ENV=test but DATABASE_URL points at "${name}". Use a database ending in "_test" (see server/.env.test.example).`,
      );
    }
  }
  return value;
}

export const env = {
  PORT: Number(process.env.PORT ?? 3000),
  NODE_ENV,
  isProduction,
  isTest: NODE_ENV === "test",
  DATABASE_URL: databaseUrl(),
  BETTER_AUTH_SECRET: authSecret(),
  BETTER_AUTH_URL: url("BETTER_AUTH_URL", "http://localhost:3000"),
  CLIENT_URL: url("CLIENT_URL", "http://localhost:5173"),
  // Where the rate limiter reads the client IP from. Must be a header the hosting proxy
  // sets (and overwrites) on every request, e.g. "fly-client-ip" or "cf-connecting-ip".
  AUTH_IP_HEADERS: list(process.env.AUTH_IP_HEADERS ?? "x-forwarded-for"),
  // IPs/CIDRs of proxies that *append* to X-Forwarded-For; skipped when finding the client IP.
  AUTH_TRUSTED_PROXIES: list(process.env.AUTH_TRUSTED_PROXIES),
};
