# Verba

Verba is a "chat with your PDFs" app. Upload documents, ask questions, and get
answers grounded only in the documents you provide.

## Stack

- `apps/web` — Next.js 16 chat UI
- `apps/server` — Express 5 API (`/api/v1`), better-auth, BullMQ producer, Prisma, S3
- `apps/worker` — BullMQ worker: PDF parsing, chunking, embeddings, pgvector writes
- `packages/*` — shared UI, Prisma client, env validation, schemas, embeddings, and S3 utilities

## Getting started

Requirements: Node 22+, pnpm 9, and Docker Desktop.

```sh
pnpm install
cp .env.local.example .env.local   # then fill in the values
pnpm dev
```

That single `pnpm dev` command:

1. starts Postgres + Redis in Docker,
2. generates the Prisma client,
3. pushes the Prisma schema to the local database,
4. runs the web app, API server, and worker together.

Open <http://localhost:3000>. Only Postgres and Redis run in Docker — the
backend is not built as a container for local development.

## Common commands

| Command                | What it does                                             |
| ---------------------- | -------------------------------------------------------- |
| `pnpm dev`             | One command: start db + redis, sync schema, run all apps |
| `pnpm dev:app`         | Run web + server + worker only (infra already up)        |
| `pnpm build`           | Build everything for production                          |
| `pnpm start`           | Run the production build locally                         |
| `pnpm compose:infra`   | Start only Postgres + Redis                              |
| `pnpm compose:down`    | Stop Postgres + Redis (data is kept)                     |
| `pnpm prisma:generate` | Rebuild the Prisma client after schema edits             |
| `pnpm prisma:dev`      | Push schema to the local database                        |
| `pnpm prisma:prod`     | Apply migrations (production)                            |
| `pnpm check-types`     | Type-check every package                                 |
| `pnpm lint`            | Lint every package                                       |

## Documentation

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for local development, production
build testing, and troubleshooting.
