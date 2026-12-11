# Verba

Verba is a "chat with your PDFs" app. Upload documents, ask questions, and get
answers grounded only in the documents you provide.

## Stack

- `apps/web` — Next.js 16 chat UI
- `apps/server` — Express 5 API (`/api/v1`), better-auth, BullMQ producer, Prisma, S3
- `apps/worker` — BullMQ worker: PDF parsing, chunking, embeddings, pgvector writes
- `packages/*` — shared UI, Prisma client, env validation, schemas, embeddings, and S3 utilities

## Prerequisites

- Node 22+
- pnpm 9
- Docker Desktop (running)

## Run it in one go

```sh
git clone <your-repo-url> verba
cd verba
pnpm install
```

Create the two env files (they are gitignored, so they do not come with the
clone):

```sh
cp .env.local.example .env.local
```

Fill in `.env.local` (see [Environment](#environment) below), then create the
frontend env file:

```sh
cat > apps/web/.env <<'EOF'
NEXT_PUBLIC_FRONTEND_URL=http://localhost:3000
NEXT_PUBLIC_BACKEND_URL=http://localhost:8000
EOF
```

<details>
<summary>Windows PowerShell version of the frontend env file</summary>

```powershell
@"
NEXT_PUBLIC_FRONTEND_URL=http://localhost:3000
NEXT_PUBLIC_BACKEND_URL=http://localhost:8000
"@ | Set-Content apps/web/.env
```

</details>

Now start everything with one command:

```sh
pnpm dev
```

That single command:

1. starts Postgres + Redis in Docker,
2. generates the Prisma client,
3. pushes the Prisma schema to the local database,
4. runs the web app, API server, and worker together.

Open **http://localhost:3000**.

### If you have ready-made env files

If you already have a working `.env.local` and `apps/web/.env`, skip the
creation steps and just run:

```sh
pnpm install && pnpm dev
```

## Environment

### `.env.local` (backend)

Minimum values to boot the app:

```env
NEXT_PUBLIC_FRONTEND_URL=http://localhost:3000
BETTER_AUTH_URL=http://localhost:8000
BETTER_AUTH_SECRET=paste-a-generated-secret-here

POSTGRES_USER=postgres
POSTGRES_PASSWORD=postgres
POSTGRES_DB=verba_db
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/verba_db?schema=public
REDIS_URL=redis://localhost:6379

# Required: the S3 client needs a region or the server will not start.
AWS_REGION=us-east-1
```

Generate `BETTER_AUTH_SECRET` with:

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

`POSTGRES_PASSWORD` and the password inside `DATABASE_URL` must match.

### `.env` (frontend)

Next.js reads env from `apps/web`, not the repo root, so this file is separate:

```env
NEXT_PUBLIC_FRONTEND_URL=http://localhost:3000
NEXT_PUBLIC_BACKEND_URL=http://localhost:8000
```

### Keys for optional features

| Variable(s)                                               | Needed for                  |
| --------------------------------------------------------- | --------------------------- |
| `GOOGLE_GEMINI_API_KEY`                                   | Chatting with documents     |
| `AWS_S3_ACCESS_KEY`, `AWS_S3_SECRET_KEY`, `AWS_S3_BUCKET` | Uploading PDFs              |
| `GOOGLE_CLIENT_ID`, `GOOGLE_API_KEY`                      | Google sign-in              |
| `GITHUB_CLIENT_ID`, `GITHUB_API_KEY`                      | GitHub sign-in              |
| `SMTP_USER`, `SMTP_PASS`                                  | Sending verification emails |

Without SMTP credentials, verification emails are printed to the terminal
running `pnpm dev`, so local sign-up works without a mail account.

## First use

1. Sign up with email/password.
2. Copy the verification link from the `pnpm dev` terminal and open it.
3. Create a chat, upload PDFs, wait for the documents to reach `READY`, then ask questions.

## URLs and ports

| URL                          | What it is                      |
| ---------------------------- | ------------------------------- |
| http://localhost:3000        | Web app                         |
| http://localhost:8000/api/v1 | API (`401` means it is healthy) |
| localhost:5432               | Postgres                        |
| localhost:6379               | Redis                           |

## Stop

```sh
Ctrl+C          # stop the app
pnpm compose:down
```

Data is kept in Docker volumes.

## Common commands

| Command                | What it does                                      |
| ---------------------- | ------------------------------------------------- |
| `pnpm dev`             | One command: Docker infra + Prisma + all apps     |
| `pnpm dev:app`         | Run web + server + worker only (infra already up) |
| `pnpm build`           | Build everything for production                   |
| `pnpm start`           | Run the production build locally                  |
| `pnpm compose:infra`   | Start only Postgres + Redis                       |
| `pnpm compose:down`    | Stop Postgres + Redis (data is kept)              |
| `pnpm prisma:generate` | Rebuild the Prisma client after schema edits      |
| `pnpm prisma:dev`      | Push schema to the local database                 |
| `pnpm prisma:prod`     | Apply migrations (production)                     |
| `pnpm check-types`     | Type-check every package                          |
| `pnpm lint`            | Lint every package                                |

## Documentation

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for deeper reference and
troubleshooting.
