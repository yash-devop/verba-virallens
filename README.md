# Verba

Verba is a "chat with your PDFs" app. Upload documents, ask questions, and get
answers grounded only in the documents you provide.

> **Jump to:** [How it works](#how-it-works) · [Key decisions](#key-decisions-and-trade-offs) · [What I left out](#what-i-left-out-and-why) · [Biggest risks](#biggest-risks) · [How this was built with AI](#how-this-was-built-with-ai) · [Not done](#not-done)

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

## How it works

```
Browser ──▶ API (:8000) ──▶ S3            ──▶ Redis/BullMQ ──▶ Worker
             │                                                    │
             │  POST /chats/:id/documents                         │  per page:
             │   1. verify chat owner (userId)                    │   download → parse text + tables
             │   2. version = latest + 1 (same filename)          │   → clean → chunk → embed
             │   3. INSERT document (PROCESSING, isLatest=false)  │   → INSERT chunks (pgvector)
             │   4. upload to S3                                  │   → promote version → READY
             │   5. enqueue "process-document"                    │
             ▼                                                    ▼
        Postgres (pgvector) ◀─────────────────────────────────────┘
             ▲
             │  retrieval: vector top-20 (≤0.70) + full-text top-10 (≤0.85)
             │             → dedupe → 5 chunks → prompt → Gemini (SSE)
```

**Ingestion.** Uploads land in S3 and a BullMQ job does the work, so the request
returns immediately with a `PROCESSING` document. The worker parses **per page**
so every chunk knows its page number, then chunks in two streams: prose
(`RecursiveCharacterTextSplitter`, 1000/200) and detected tables serialized to
Markdown (split by row, header repeated). Chunks are embedded with a local
MiniLM model (384 dims) and inserted with raw SQL because Prisma cannot write a
`vector` column. Only after the chunks are committed does the document become
`READY` and get promoted to `isLatest`.

**Answering.** The question is embedded with the same model and matched two
ways: cosine similarity, and Postgres full-text (because embeddings handle exact
identifiers like `MARIGOLD-42` badly). Both are scoped in SQL to the chat's
documents **and** `userId` **and** `status = 'READY'` **and** `isLatest = true`.
Anything below the relevance floor is discarded. If nothing survives, the server
returns a fixed refusal **without calling Gemini**, so "not in your documents"
is deterministic. Otherwise the chunks go into a system instruction plus an
`<untrusted_document_context>` block, and the streamed answer cites chunks inline
as `[1]`, `[2]` while the matching source pills (name · version · page) arrive
on a `citations` event before the first token.

Full detail: [`FEATURES.md`](FEATURES.md) §11–§13.

---

## Key decisions and trade-offs

| Decision                | What I chose                                                                             | What I gave up                                                                                               |
| ----------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| **Checkable answers**   | Inline `[n]` markers + source pills that expand to the retrieved snippet                 | A "sources" list at the end is simpler, but it separates a claim from its evidence                           |
| **Versioning trigger**  | Same filename = next version, promoted only after successful processing                  | Uploading two unrelated files with the same name silently versions one; no version history UI beyond a badge |
| **Chat titles**         | First question → Gemini title (truncated-question fallback), streamed as a `title` event | One extra cheap model call per chat; a rename made before the first answer is never overwritten              |
| **Refusal**             | Measured floor (0.70 / 0.85) and a refusal returned before any LLM call                  | A legitimate question just past the floor is refused. This needs calibration, not a round number             |
| **Small talk**          | Anchored greeting whitelist → scoped Gemini reply; everything else stays grounded        | "Hi, what is 1+1?" counts as a question, so it refuses instead of being answered                             |
| **Tables**              | Detect vector-drawn grids, serialize to Markdown, repeat the header per split            | Table text ends up indexed twice (flattened prose + Markdown); whitespace-aligned tables are not detected    |
| **Untrusted documents** | Rules in a real `systemInstruction`; chunks in delimited, data-only blocks               | No architectural isolation like a separate model call per document, so this remains prompt-level             |
| **Embeddings**          | Local `all-MiniLM-L6-v2`, quantized, 384 dims                                            | No hosted API cost or network dependency, but a ~256-token window truncates long chunks                      |
| **Retrieval tuning**    | Constants in code, not env vars                                                          | Changing a floor needs a deploy — deliberately, because a wrong env value silently broke retrieval once      |
| **Vector search**       | Exact scan (`<=>`), no ANN index                                                         | Correct and fast at this size; it becomes linear as the corpus grows                                         |

The one I would defend hardest is the **refusal floor**, because it inverts the
usual default: the system would rather say "I don't know" than produce a
plausible sentence. That is the whole promise of the product, and it is also the
decision I got wrong first — see [`docs/AI-USAGE.md`](docs/AI-USAGE.md).

---

## What I left out and why

- **OCR / scanned PDFs** — needs a render-and-OCR pipeline. Instead of indexing
  garbage, a scanned file fails visibly with `PDF_PARSE_FAILED`.
- **Other formats (DOCX, images)** — the brief is PDFs. Parsing is already
  per-page and isolated, so this is a contained change, not an architectural one.
- **Sharing, teams, workspaces** — the requirement is the opposite (strict
  isolation). Sharing would be a new permission model, not a flag.
- **A cross-encoder reranker** — would beat the lexical arm on paraphrases, at
  the cost of latency and another model in the image.
- **Upload limits, rate limiting, automated tests** — the honest answer is time.
  Listed in [Not done](#not-done) rather than half-built.
- **ANN index on the vector column** — an exact scan is correct, and at this
  corpus size it is also fast.

---

## Biggest risks

1. **Thresholds are calibrated on a small corpus.** A document worded very
   differently could sit just outside 0.70 and be refused. The lexical arm
   mitigates this; it does not remove it.
2. **No upload limit.** A very large PDF can exhaust worker memory, and the retry
   policy will try it three times before giving up.
3. **Prompt injection is designed, not adversarially tested.** The system
   channel and untrusted delimiters are in place, but no malicious PDF has been
   run end to end.
4. **Table extraction depends on drawn borders.** Real tables with merged cells
   and wrapped rows will lose structure.
5. **Memory scales with the document.** The whole PDF and all of its vectors are
   held at once; there is no page cap or streaming parse.
6. **No automated tests.** A regression in scoping or in a retrieval floor would
   be caught by hand or not at all.

---

## How this was built with AI

The repo carries a persistent instruction file (`AGENTS.md`) describing the
architecture, conventions, and the rules the agent must follow — service /
controller / query-hook shapes, response envelope, "no comments unless asked",
which component library to use. Work was done feature by feature, each one
type-checked, linted, and verified against the running stack rather than mocks.

Full write-up, including the main system prompt and **one place the AI was
wrong**: [`docs/AI-USAGE.md`](docs/AI-USAGE.md).

---

## How I verified it

There are no automated tests yet ([Not done](#not-done)), so verification was run
live against the real server, real embeddings, and real Gemini:

- A question with no matching documents → fixed refusal, no LLM call.
- Version 2 of a file uploaded → answers cite `v2` and never `v1`.
- Page + snippet in the citation → correct page, snippet matches the passage.
- A paraphrased question at 0.78 vector distance → recovered by the lexical arm.
- `describe more` after a question → answered from the previous question's context.
- Two off-topic questions → refused.
- A bordered-table PDF → cell values answered (`1530`, `Tomas Weber`,
  `BDG-1017`) with citations on the right page.
- A second user's chat/document ids → denied.
- Hard delete → gone from the library, retrieval, and S3.

---

## Not done

Tracked with reasons in [`requirements.md`](requirements.md) §8 and
[`FEATURES.md`](FEATURES.md) §16. Summary:

| Gap                       | Note                                                  |
| ------------------------- | ----------------------------------------------------- |
| Automated tests           | Zero test files; verification above was manual        |
| Upload size / page limits | Multer has a MIME filter only                         |
| Rate limiting             | No limiter on upload or chat endpoints                |
| Log noise                 | Multer logs the file object; worker logs every vector |
| Sidebar search            | Rendered, not wired                                   |
| Observability             | `console.log` only                                    |
| Accessibility audit       | Never run                                             |
| Demo video, deployed URL  | Local one-command run only                            |

---

## Documentation

| File                                   | What it covers                                       |
| -------------------------------------- | ---------------------------------------------------- |
| [`requirements.md`](requirements.md)   | Requirements, status per item, decisions, known gaps |
| [`FEATURES.md`](FEATURES.md)           | As-built feature reference, pipeline, data model     |
| [`docs/AI-USAGE.md`](docs/AI-USAGE.md) | AI setup, main prompts, and where the AI was wrong   |
| [`AGENTS.md`](AGENTS.md)               | The always-on instruction file used while building   |
