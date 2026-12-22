# Implementation Plan

Builds on [project-scope.md](project-scope.md) and [tech-stack.md](tech-stack.md).

Each phase ends with something working that can be demoed. Phases are ordered so the core ticket system works **without AI first**; AI is layered on top, so a failure in the AI never breaks ticket handling.

---

## Phase 1 - Project Setup

Goal: an empty app that runs locally, end to end.

- [x] 1.1 Create the repository structure (Bun workspaces: `client/` for React, `server/` for Express) with shared TypeScript config
- [x] 1.2 Scaffold the frontend: React + Vite + TypeScript
- [x] 1.3 Add Tailwind CSS and initialise shadcn/ui
- [x] 1.4 Scaffold the backend: Express + TypeScript on Bun with a `GET /api/health` endpoint
- [x] 1.5 Create a local database in the existing PostgreSQL install and set `DATABASE_URL` in `.env`
- [x] 1.6 Add Prisma and connect it to the database
- [ ] 1.7 Add environment variable loading and validation (e.g. with Zod) and a `.env.example`
- [x] 1.8 Configure the Vite dev proxy so the frontend can call `/api`
- [ ] 1.9 Add ESLint and Prettier
- [x] 1.10 Set up `bun test` on the server and write passing tests
- [x] 1.11 Add a README with setup and run instructions

**Done when:** `bun run dev` starts both apps and the frontend shows the health check result.

---

## Phase 2 - Authentication

Goal: admins and agents can log in and out using database sessions.

- [x] 2.1 Prisma schema: `User` model (Better Auth `User` + `Account` models; password lives on `Account`; `role` and `isActive` columns)
- [x] 2.2 Prisma schema: `Session` model (id, userId, expiresAt, createdAt)
- [x] 2.3 Run the first migration
- [x] 2.4 Password hashing helpers (provided by Better Auth)
- [x] 2.5 Seed script that creates the initial admin from `ADMIN_EMAIL` / `ADMIN_PASSWORD` (skips if an admin already exists)
- [x] 2.6 Login: Better Auth `POST /api/auth/sign-in/email` (creates the session row, sets an `HttpOnly`, `SameSite=Lax` cookie, `Secure` in production) - no custom route
- [x] 2.7 Logout: Better Auth `POST /api/auth/sign-out` (deletes the session row and clears the cookie) - no custom route
- [x] 2.8 Current user: Better Auth `GET /api/auth/get-session`
- [x] 2.9 Auth middleware: `requireAuth` (`server/src/lib/require-auth.ts`) - 401 without a valid session, 403 for inactive users, session on `res.locals.auth`
- [x] 2.10 Role middleware: `requireAdmin`
- [x] 2.11 Rate-limit the login endpoint (Better Auth limiter, database storage, 5/min for sign-in; production only)
- [ ] 2.12 Job or check that removes expired sessions
- [x] 2.13 Frontend: login page
- [x] 2.14 Frontend: auth context, protected routes and redirect to login
- [x] 2.15 Frontend: app layout (sidebar/nav, logout button)
- [ ] 2.16 Tests: login success/failure, expired session, logout, admin-only access (all but expired session done)

**Done when:** the seeded admin can log in, refresh the page and stay logged in, and log out.

---

## Phase 3 - User Management (Admin Only)

Goal: the admin can create and manage agents.

- [ ] 3.1 `GET /api/users` - list users (admin only)
- [ ] 3.2 `POST /api/users` - create an agent with name, email and password (validate input, unique email)
- [ ] 3.3 `PATCH /api/users/:id` - edit name/email, reset password
- [ ] 3.4 Deactivate an agent: set `isActive = false` and delete all their sessions (immediate logout) - `deactivateUser()` in `server/src/lib/users.ts` is done; the API route is not
- [x] 3.5 Block login for inactive users (session-create hook in `auth.ts`)
- [ ] 3.6 Prevent the admin from deactivating themselves
- [ ] 3.7 Frontend: users page with a table of users
- [ ] 3.8 Frontend: create agent form (dialog)
- [ ] 3.9 Frontend: edit / deactivate actions
- [x] 3.10 Hide the users page from agents in the nav
- [ ] 3.11 Tests: admin-only access, create, deactivate revokes sessions

**Done when:** the admin creates an agent, the agent logs in, and deactivating them logs them out immediately.

---

## Phase 4 - Core Tickets (Manual)

Goal: a working ticket system without email or AI. Tickets can be created via a seed script for now.

- [ ] 4.1 Prisma schema: `Ticket` (id, subject, status `OPEN | RESOLVED | CLOSED`, category `GENERAL_QUESTION | TECHNICAL_QUESTION | REFUND_REQUEST` (nullable until classified), senderEmail, senderName, assignedToId, timestamps)
- [ ] 4.2 Prisma schema: `Message` (id, ticketId, direction `INBOUND | OUTBOUND`, body, authorId for agent replies, email headers for threading, createdAt)
- [ ] 4.3 Migration and a seed script with sample tickets
- [ ] 4.4 `GET /api/tickets` - list with filters (status, category, assignee), search, sorting and pagination
- [ ] 4.5 `GET /api/tickets/:id` - ticket with its messages
- [ ] 4.6 `PATCH /api/tickets/:id` - change status, category, assignee
- [ ] 4.7 Frontend: ticket list page using TanStack Table
- [ ] 4.8 Frontend: filters (status, category) and sorting controls
- [ ] 4.9 Frontend: pagination, with filters stored in the URL
- [ ] 4.10 Frontend: ticket detail page showing the message thread
- [ ] 4.11 Frontend: status and category dropdowns on the detail page
- [ ] 4.12 Frontend: reply box (saves an outbound message; sending comes in Phase 5)
- [ ] 4.13 Tests: filtering, sorting, status changes

**Done when:** an agent can browse, filter, open, reply to and resolve seeded tickets.

---

## Phase 5 - Email Integration

Goal: real emails become tickets, and agent replies are emailed back.

- [ ] 5.1 **Decision:** choose the email provider (Postmark or SendGrid) and set up an account and domain (SPF/DKIM)
- [ ] 5.2 `POST /api/webhooks/inbound-email` - receive inbound email from the provider
- [ ] 5.3 Verify the webhook is genuinely from the provider (signature or secret)
- [ ] 5.4 Parse sender, subject, body (prefer plain text, strip quoted reply history)
- [ ] 5.5 Threading: if `In-Reply-To` / `References` match an existing ticket, add a message to it instead of creating a new ticket
- [ ] 5.6 Reopen a resolved ticket when the student replies to it (confirm desired behaviour)
- [ ] 5.7 Idempotency: ignore duplicate webhook deliveries (store the provider message ID)
- [ ] 5.8 Filter auto-replies and out-of-office messages (`Auto-Submitted` header) to avoid reply loops
- [ ] 5.9 Outbound email service: send agent replies with correct threading headers
- [ ] 5.10 Send replies through a background job (pg-boss) with retries; show send failures on the ticket
- [ ] 5.11 Attachments: store or ignore for v1 (decide; at minimum, show that an attachment existed)
- [ ] 5.12 Tests: new ticket, reply threading, duplicates, auto-reply filtering

**Done when:** emailing the support address creates a ticket, an agent replies from the app, and the student's reply lands in the same ticket.

---

## Phase 6 - AI Classification & Summaries

Goal: every new ticket is automatically categorised and summarised.

- [ ] 6.1 Set up pg-boss workers (if not already done in Phase 5)
- [ ] 6.2 Create the Claude API client wrapper (`@anthropic-ai/sdk`, API key from env, error handling, retries)
- [ ] 6.3 When a ticket is created, enqueue a `process-ticket` job (never call AI inside the webhook)
- [ ] 6.4 Classification: structured output that must return one of the three categories
- [ ] 6.5 Save the category; record whether it was set by AI or an agent
- [ ] 6.6 Summary: generate a short summary and store it on the ticket
- [ ] 6.7 Show the summary at the top of the ticket detail page
- [ ] 6.8 Handle failures: tickets stay unclassified and visible; show an "AI unavailable" state and allow retry
- [ ] 6.9 Agents can override the AI's category
- [ ] 6.10 Log token usage per call for cost tracking
- [ ] 6.11 Build a small test set of real (anonymised) emails and check classification accuracy

**Done when:** new emails appear in the list already categorised and summarised.

---

## Phase 7 - Knowledge Base & AI Replies

Goal: AI drafts replies grounded in the knowledge base.

- [ ] 7.1 **Decision:** where knowledge base content comes from (existing docs, FAQs, website) and who maintains it
- [ ] 7.2 **Decision:** suggested replies only, auto-send, or hybrid (e.g. auto-send only for some categories)
- [ ] 7.3 Prisma schema: `KnowledgeArticle` (title, content, timestamps)
- [ ] 7.4 Admin page to create, edit and delete knowledge base articles
- [ ] 7.5 Build the system prompt: tone guidelines + full knowledge base, with prompt caching
- [ ] 7.6 Generate a suggested reply as part of the `process-ticket` job and store it
- [ ] 7.7 Frontend: show the suggested reply in the reply box for the agent to edit and send
- [ ] 7.8 Instruct the AI to say when the knowledge base has no answer instead of guessing; flag those tickets for a human
- [ ] 7.9 "Regenerate reply" button
- [ ] 7.10 Track whether agents sent the suggestion as-is, edited it, or discarded it (quality metric)
- [ ] 7.11 (If auto-send is chosen) auto-send only for allowed categories, mark sent messages as AI-generated, and never auto-send refund requests
- [ ] 7.12 (If auto-send is chosen) safety rule: route sensitive topics (e.g. wellbeing, safeguarding, complaints) straight to a human

**Done when:** opening a ticket shows a ready-to-send, knowledge-based draft reply.

---

## Phase 8 - Dashboard

Goal: an overview of all tickets.

- [ ] 8.1 `GET /api/dashboard/stats` - counts by status and category, tickets created per day
- [ ] 8.2 Average time to first response and time to resolution
- [ ] 8.3 AI metrics: share of AI replies sent unedited, classification overrides
- [ ] 8.4 Frontend: stat cards for the key numbers
- [ ] 8.5 Frontend: charts (tickets over time, by category)
- [ ] 8.6 Links from dashboard numbers to the pre-filtered ticket list

**Done when:** the admin sees ticket volume, status and AI performance at a glance.

---

## Phase 9 - Hardening & Deployment

Goal: the system is production-ready.

- [ ] 9.1 **Decision:** hosting platform (Railway, Render or Fly.io)
- [ ] 9.2 Dockerfile for the app (serves built frontend + API)
- [ ] 9.3 Provision hosted PostgreSQL (Neon or similar) and run migrations on deploy
- [ ] 9.4 Run the admin seed on first deploy
- [ ] 9.5 Set production environment variables and secrets
- [ ] 9.6 Point the email provider's inbound webhook at the production URL
- [ ] 9.7 Security review: CSRF protection, input validation, security headers (helmet), CORS
- [ ] 9.8 Error logging and monitoring (e.g. Sentry)
- [ ] 9.9 Database backups
- [ ] 9.10 Playwright end-to-end tests for the critical flows (login, view ticket, reply)
- [ ] 9.11 CI pipeline: lint, type-check and tests on every push
- [ ] 9.12 Data retention and privacy review (student data sent to the AI provider)

**Done when:** the app is live, receiving real support emails, with monitoring and backups in place.

---

## Open Decisions

These are needed before or during the phase noted:

| Decision | Needed by |
|---|---|
| Email provider (Postmark vs. SendGrid vs. existing inbox) | Phase 5 |
| Does a student reply reopen a resolved ticket? What moves Resolved to Closed? | Phase 5 |
| Attachment handling for v1 | Phase 5 |
| Knowledge base source and owner | Phase 7 |
| Suggested replies only vs. auto-send vs. hybrid | Phase 7 |
| Hosting platform | Phase 9 |
| Privacy and data retention requirements | Phase 9 |
