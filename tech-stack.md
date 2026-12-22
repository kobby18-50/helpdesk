# Tech Stack

TypeScript end-to-end, so the frontend and backend share types for tickets, users, statuses and categories.

## Overview

| Layer | Choice |
|---|---|
| Language | TypeScript |
| Runtime & package manager | Bun (workspaces for `client/` and `server/`) |
| Frontend | React + Vite, Tailwind CSS, shadcn/ui |
| Data tables & fetching | TanStack Table + TanStack Query |
| Backend | Express on Bun |
| Database | PostgreSQL + Prisma |
| Background jobs | pg-boss (Postgres-backed queue) |
| Authentication | Better Auth (email/password, database sessions in PostgreSQL via the Prisma adapter) |
| Email | Postmark or SendGrid (inbound webhook + outbound sending) |
| AI | Claude API via `@anthropic-ai/sdk` |
| Testing | `bun test` (server), Vitest (client), Playwright (end-to-end) |
| Deployment | Docker on Railway, Render or Fly.io |

## Frontend

- **React + Vite** - fast dev server and build for an admin-style single-page app.
- **Tailwind CSS + shadcn/ui** - consistent, accessible UI components with minimal custom styling.
- **TanStack Table** - filtering, sorting and pagination for the ticket list.
- **TanStack Query** - server data fetching, caching and refetching.

## Backend

- **Bun + Express** - Express running on the Bun runtime; REST API for the frontend and the endpoint for inbound email webhooks.
- **PostgreSQL + Prisma** - relational data (tickets, users, messages, sessions) with type-safe queries and migrations.
- **pg-boss** - background job queue stored in Postgres (no Redis needed). AI processing runs as jobs, never inside the email webhook, so a ticket is always saved even if the AI is slow or unavailable.

## Authentication

[Better Auth](https://better-auth.com) with email/password and database sessions stored in PostgreSQL (Prisma adapter, no cookie cache or secondary storage). Config: `server/src/lib/auth.ts`; endpoints are mounted at `/api/auth/*` (`sign-in/email`, `sign-out`, `get-session`). Public sign-up is disabled.

- On login, the server creates a session row (session ID, user ID, expiry) in the `session` table. Sessions expire after 12 hours idle.
- The session ID is sent to the browser in a cookie marked `HttpOnly` and `SameSite=Lax`, and `Secure` in production.
- Each request looks up the session in the database to identify the user and their role.
- Logout deletes the session row. An admin disabling an agent sets `isActive = false` and deletes all their session rows, which revokes access immediately; inactive users cannot sign in again.
- In production, sign-in is rate-limited (5 attempts per minute per IP); development is not rate-limited.
- Users cannot change their own profile (`/update-user` is disabled) or role.
- Passwords are hashed by Better Auth (scrypt) and never stored in plain text.
- Roles: **admin** and **agent**. Admin-only routes (user management) are enforced on the server.
- The initial admin account is created on first deploy from environment variables (e.g. `ADMIN_EMAIL`, `ADMIN_PASSWORD`) via a seed script.

## Email

- **Postmark or SendGrid** - inbound email is delivered to the backend as an HTTP webhook. Replies are sent through the same provider.
- Replies are threaded using email headers (`Message-ID`, `In-Reply-To`, `References`) so student replies attach to the existing ticket.
- Alternative: use the Gmail or Microsoft Graph APIs if an existing inbox must be used.

## AI

- **Claude API** (`@anthropic-ai/sdk`), default model **Claude Opus 5.5** (`claude-opus-5-5`).
- Used for: ticket classification, summaries and suggested/auto-generated replies.
- **Classification** uses structured outputs so the model must return exactly one of: `general_question`, `technical_question`, `refund_request`.
- **Knowledge base** - start by including the full knowledge base in the system prompt with prompt caching (cheaper and faster for repeated reads). Add retrieval (e.g. pgvector) only if the knowledge base outgrows that approach.
- Claude Haiku 5.5 (`claude-haiku-5-5`) is an option for classification if cost becomes a concern. Evaluate on real tickets before switching.

## Testing

- **`bun test`** - server unit and integration tests.
- **Vitest** - client component tests.
- **Playwright** - end-to-end tests of key flows (login, ticket list, replying).

## Deployment

- **Docker** containers on **Railway, Render or Fly.io**.
- **Database:** hosted PostgreSQL on **Neon** (or a similar service) in production.
- **Local development** uses a locally installed PostgreSQL. Only `DATABASE_URL` changes between environments.
- Match the local PostgreSQL major version to the production version where possible.

## Avoided (for now)

- Microservices or a separate vector database: unnecessary at this scale.
- Calling the AI inside the email webhook: risks losing tickets if the AI call fails.
