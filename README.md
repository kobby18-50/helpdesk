# Helpdesk

AI-powered ticket management system. See [project-scope.md](project-scope.md), [tech-stack.md](tech-stack.md) and [implementation-plan.md](implementation-plan.md).

## Structure

```
helpdesk/
├── client/   React + Vite + TypeScript (port 5173)
├── server/   Express + TypeScript on Bun (port 3000)
└── package.json   Bun workspaces root
```

In development, Vite proxies `/api/*` requests to the Express server, so the client calls `fetch("/api/...")` with no CORS setup.

## Prerequisites

- [Bun](https://bun.sh) 1.4+
- PostgreSQL (local install for development)

## Setup

```sh
bun install
cp server/.env.example server/.env   # then edit values
```

## Scripts (run from the repo root)

| Command | Description |
|---|---|
| `bun run dev` | Start server and client together |
| `bun run dev:server` | Start only the API (with watch mode) |
| `bun run dev:client` | Start only the frontend |
| `bun run test` | Run tests (`bun test` on the server) |
| `bun run typecheck` | Type-check both workspaces |
| `bun run build` | Production build of both workspaces |

Open http://localhost:5173 - the page shows the API health status.
