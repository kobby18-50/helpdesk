# Helpdesk

AI-powered support ticket management system: receives support emails, creates tickets, uses AI to classify, summarise and draft replies from a knowledge base. Users are admins and agents.

Key docs - read before planning work:
- [project-scope.md](project-scope.md) - features, ticket statuses, categories, roles
- [tech-stack.md](tech-stack.md) - chosen technologies and rationale
- [implementation-plan.md](implementation-plan.md) - phased task list; tick tasks off (`- [x]`) as they are completed

## Documentation lookup

Always use the **context7** MCP server to fetch up-to-date documentation before writing or changing code that depends on a library, framework or tool (Bun, Express, React, Vite, Prisma, TanStack, Tailwind, shadcn/ui, pg-boss, Anthropic SDK, etc.). Do not rely on memory for APIs, config options or CLI flags - versions in this project are recent (e.g. Express 5, React 19, Vite 8, TypeScript 7).

1. `resolve-library-id` to get the library ID (use a versioned ID when one matches the installed version in `package.json`).
2. `query-docs` with a specific, single-topic question.

## Structure

```
helpdesk/
├── package.json        Bun workspaces root (client, server)
├── tsconfig.base.json  shared strict TS config
├── client/             React 19 + Vite + TypeScript (port 5173)
└── server/             Express 5 on Bun + TypeScript (port 3000)
    └── src/
        ├── app.ts      builds the Express app (no listen) - imported by tests
        ├── index.ts    entry point: creates app and calls listen
        ├── env.ts      environment config
        └── routes/     one router per resource, mounted under /api
```

In development Vite proxies `/api/*` to the server, so the client uses relative URLs (`fetch("/api/...")`).

## Commands

Run from the repo root:

- `bun install` - install all dependencies
- `bun run dev` - start client and server together
- `bun run test` - run tests (`bun test` in server)
- `bun run typecheck` - type-check both workspaces
- `bun run build` - production build

Run `bun run typecheck` and `bun run test` after making changes.

## Conventions

- **Bun** is the runtime and package manager. Use `bun add` / `bun run` / `bunx`, never npm, yarn or pnpm.
- TypeScript strict mode everywhere; no `any` without a good reason.
- UI uses shadcn/ui (default `base-nova` style, Base UI primitives, neutral theme; config in `client/components.json`). Add components from `client/` with `bunx --bun shadcn@latest add <name>`; they go in `client/src/components/ui`. Import client code via the `@/` alias (`@/components/ui/button`, `@/lib/utils`).
- Keep `app.ts` free of side effects; startup work (DB connection, job workers) belongs in `index.ts`.
- All API routes live under `/api` and return JSON, including errors (`{ "error": "..." }`).
- Use `StatusCodes` (and `ReasonPhrases` for generic error messages) from `http-status-codes` - never hard-code numeric HTTP status codes, in routes or tests.
- Express 5 forwards errors from async handlers automatically - no try/catch wrappers just to call `next(err)`.
- Server tests use `bun:test` and start the app on port 0 (`createApp().listen(0)`).
- Environment variables go in `server/.env` (git-ignored); document every new variable in `server/.env.example`.
- Never call the AI inside a request/webhook handler - enqueue a background job instead.

## Domain rules

- Ticket statuses: `OPEN`, `RESOLVED`, `CLOSED`.
- Ticket categories (exactly one): `GENERAL_QUESTION`, `TECHNICAL_QUESTION`, `REFUND_REQUEST`.
- Roles: `ADMIN`, `AGENT`. The initial admin is seeded from env vars; only admins manage users.
- Authentication uses database sessions (session rows in PostgreSQL, `HttpOnly` cookie) - not JWTs.

## Database

- Local development: locally installed PostgreSQL. Production: Neon (or similar). Only `DATABASE_URL` differs.
- Prisma 7 with the `@prisma/adapter-pg` driver adapter. Config in `server/prisma.config.ts`, schema in `server/prisma/schema.prisma`.
- Import the shared client from `server/src/db.ts` (`import { prisma } from "./db"`); never create another `PrismaClient`.
- The generated client lives in `server/src/generated/prisma` (git-ignored); regenerate with `bun run db:generate` after schema changes.
- Run Prisma CLI through the server scripts (`bun run db:migrate`, `db:studio`, ...) - they use `bunx --bun` so Bun loads `.env`.
- Keep `prisma` and `@prisma/client` on the same exact version.
