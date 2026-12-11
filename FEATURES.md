# Verba — Current Working, Feature by Feature

**What it is:** a "chat with your PDFs" app. Sign up, upload PDFs, ask questions, and get answers grounded in those documents only. Next.js 16 (App Router) + Tailwind v4 frontend, Express 5 API, BullMQ worker, Postgres + pgvector, S3, Gemini.

**Architecture at a glance**

| Layer   | Where                                | Role                                        |
| ------- | ------------------------------------ | ------------------------------------------- |
| Web     | `apps/web` (port 3000)               | Landing page, auth screens, chat UI         |
| API     | `apps/server` (port 8000, `/api/v1`) | Auth, chats, documents, message streaming   |
| Worker  | `apps/worker`                        | PDF → text → chunks → embeddings → pgvector |
| DB      | Postgres 5432 + pgvector             | Users, chats, documents, chunks, vectors    |
| Queue   | Redis 6379 (BullMQ)                  | `document-queue`                            |
| Storage | S3                                   | Original PDFs, presigned downloads          |
| LLM     | Gemini `gemini-3.5-flash-lite`       | Streamed, grounded answers                  |

---

## 1. End-to-end flow

1. User lands on `/`, reads marketing page, clicks **Get started free**.
2. Signs up on `/signup` (email + password, or Google/GitHub).
3. Account requires email verification → `/verify-email`. Locally, the link is printed to the `pnpm dev` terminal.
4. Verified user hits `/dashboard` (new chat screen).
5. Types a question and/or stages PDFs, then sends.
6. App creates the chat → uploads files → attaches library docs → waits for indexing to finish → redirects to `/dashboard/chats/:id` → auto-sends the first prompt.
7. Worker processes each PDF asynchronously: S3 download → parse → clean → chunk → embed → insert vectors → mark `READY`.
8. Sending a message embeds the question, retrieves the 5 closest chunks from that chat's `READY` documents, builds a grounded prompt with the last 10 messages of history, and streams the Gemini answer token by token.
9. Assistant answer is saved and rendered as Markdown.

---

## 2. Landing page (`/`)

Sections in order: Nav → Hero → Credibility strip → How it works → Feature bento → Principles → FAQ → Final CTA → Footer.

**Sticky navigation**

- Logo → `/`
- Anchor links: **How it works**, **Features**, **FAQ**
- **Sign in** → `/login`
- **Get started** → `/signup`
- Nav goes transparent → blurred/background with bottom border after 12px of scroll.

**Hero**

- Badge: "PDFs, finally answerable"
- Headline: "Stop re-reading the same 40 pages." (animated underline sweep)
- Subtext about answers built from exact passages
- **Get started free** → `/signup`
- **See how it works** → scrolls to `#how-it-works`
- Animated product demo card that loops every 8s:
  - user question appears
  - `vendor-agreement.pdf` badge flips `Processing` → `Ready`, chunk count "284 chunks"
  - three retrieved chunk cards appear (file + section)
  - answer streams in with a blinking caret
  - fades out and restarts
  - respects `prefers-reduced-motion` (static final state, no animation)

**How it works** — three numbered steps: **Attach** (PDFs from composer or library), **Index** (download → extract → clean → chunk → embed, visible status), **Ask** (question embedded, matched, answered from closest passages, streamed).

**Feature bento** — "Built to be checked", anchored by a large card **"It says when it doesn't know"** with a real sample refusal ("I couldn't find that in your documents…"), plus four cells: document library, many documents in one thread, visible indexing, Markdown-formatted answers.

**FAQ** — accordion with 6 questions: what can I upload, does it use anything besides my documents, what if a document fails, can I ask across several documents, who can see my documents, do I need a credit card.

**Motion** — scroll-reveal wrappers, spring transitions, reduced-motion fallbacks.

---

## 3. Auth screens

### Login (`/login`)

- Email + password fields, Zod-validated, inline field errors.
- **Eye / eye-off** button toggles password visibility.
- **Log in** button → "Logging in..." while pending, disabled during request.
- **Google** and **Github** social buttons.
- **Sign up** link → `/signup`.
- Errors show as toasts, with an optional **Retry** action and **Dismiss**.
- If the account is unverified (`EMAIL_NOT_VERIFIED`): toast + redirect to `/verify-email?email=…`.
- Success: toast "Logged in successfully" then redirect to `/dashboard`.
- Social sign-in failures are surfaced as toasts (not a silent click).

### Signup (`/signup`)

- Username, email, password; same show/hide password toggle.
- **Sign up** → "Signing up..." while pending.
- **Google** / **Github** buttons.
- **Login** link → `/login`.
- Success: toast "Account created successfully" → `/verify-email?email=…`.

### Verify email (`/verify-email`)

- Email field, pre-filled from `?email=` or `localStorage`.
- **Send verification email** button.
- 60-second resend cooldown showing **"Resend in 59s"**, then "Sending...", then enabled.
- Invalid/expired-link error message when `?error=` is present.
- **Back to login** clears the stored email and returns to `/login`.
- If the session is already verified, auto-redirects to `/dashboard`.
- Locally with no `SMTP_USER`/`SMTP_PASS`, the verification link is logged in the server terminal instead of emailed.

### Route protection (`/dashboard/*`)

- Not signed in → redirect `/login`.
- Signed in but email unverified → redirect `/verify-email`.
- Loading state renders nothing briefly (no flash of protected UI).

---

## 4. App shell / sidebar

Collapsible sidebar (`collapsible="icon"` — collapses to icons on desktop; sheet on mobile).

**Top**

- Verba logo → `/dashboard` (switches to solo mark when collapsed)
- Sidebar trigger (expand/collapse)
- **Search…** input (present, visual only — does not filter chats yet)

**Chats group**

- **New chat** item → `/dashboard`, highlighted when already there
- Group label **Chats**
- Chat list:
  - active chat highlighted
  - click → `/dashboard/chats/:id`
  - hover reveals a **⋯** action button
  - loading → skeleton rows
  - failure → **Retry** with message "Something went wrong while loading chats."
  - empty → "No chats found"

**Chat row action menu (⋯)**

- **Rename** → inline input: autofocus, Enter saves, **Escape** cancels, blur saves, empty title is ignored
- **Delete** (red) → deletes chat; if you're viewing that chat, you're sent back to `/dashboard`

**Footer**

- Avatar circle with the user's first initial
- Name + email (hidden when collapsed)
- **Logout** icon button with tooltip → signs out → `/login`

---

## 5. New chat screen (`/dashboard`)

- Large welcome: **"What can I help you with?"** + "Upload your documents and ask questions…"
- **Documents picker** aligned right (see §7)
- **Progress row** while submitting, with spinner + label + "N remaining":
  - `Creating chat...`
  - `Uploading documents...`
  - `Attaching documents...`
  - `Indexing documents...`
  - `Opening chat...`
- **Composer** (see §6)
- **Suggestion chips** that fill the composer:
  - "Summarize my latest document"
  - "What are the key takeaways?"
  - "Draft a follow-up email"

**What happens on submit**

1. Prompt is trimmed; empty prompts do nothing.
2. Chat is created titled **"Untitled chat"**.
3. Staged files are uploaded to that chat.
   - If upload fails: toast, prompt restored, and you're moved into the created chat instead of sending an ungrounded message.
4. Staged library documents are attached (`Promise.allSettled` — one failure doesn't cancel the rest; each failure toasts).
5. The screen polls document status every 1.5s (90s cap) until nothing is `PROCESSING`, showing the remaining count — because retrieval only sees `READY` docs and the first answer would otherwise have no context.
6. Document queries are invalidated.
7. If any document ended up `FAILED`: toast "N documents failed to process — the answer may be missing those documents."
8. Prompt is stashed and the app navigates to `/dashboard/chats/:id` (replace, so Back doesn't return to an emptied welcome screen).
9. The chat page auto-sends the stashed prompt once history has loaded.

---

## 6. Composer (both screens)

- Rounded input container; border/ring highlights on focus.
- **Paperclip** button (tooltip "Attach documents") → hidden file input.
- File input accepts `.pdf,application/pdf`, multiple.
- Only PDFs pass the client filter; non-PDFs are silently ignored.
- On the new-chat screen, files are **staged**; inside a chat they **upload immediately**.
- Textarea:
  - placeholder **"Ask anything about your documents..."**
  - auto-grows up to 160px, then scrolls
  - **Enter** submits, **Shift+Enter** adds a newline
- **Submit** button with ↵ icon:
  - disabled and 40% opacity when the input is empty/whitespace
  - label "Submit"
- While sending on the new-chat screen, the button/submit path is guarded against double submission.

---

## 7. Document selectors (two variants)

### A. New-chat documents picker

**Trigger button** (top right of welcome area):

- File icon + **"N documents"** or **"No documents"**
- dashed border when empty
- chevron rotates when open
- opens a 320px popover

**Popover:**

- Header: **"Documents (N)"** + **Upload** button (paperclip)
- Empty state: "No documents attached yet. Upload a PDF or pick from your library." + **Upload documents** button
- Staged files:
  - file icon, filename, sublabel **"New upload"**
  - **remove** (trash) button per file
- Staged library documents:
  - file icon, name, status badge
  - **remove** (unlink) button per document
- **"Attach from library"** section:
  - every library document not already staged
  - status badge + **Attach** (link) button per document
- Footer note: **"Attached to your chat when you send your first message."**

Nothing is uploaded or linked until the first message is sent.

### B. In-chat documents popover

**Trigger button** (in the chat's top bar):

- File icon + document name + status badge
- With more than one document, the name/badge **rotates every 3 seconds**
- Shows **"No documents"** with dashed border when empty
- Chevron rotates when open

**Popover:**

- Header: **"Documents (N)"** + **Upload** button (only when at least one doc exists)
- Empty state: "No documents attached yet. Upload a PDF to start asking questions." + **Upload documents** button
- Per attached document:
  - filename
  - **Processing** (amber) / **Ready** (green) / **Failed** (red) badge
  - failure reason text for `FAILED` documents
  - **Detach** (unlink, tooltip "Detach from this chat") — removes the chat link, keeps the file in the library
  - **Download** (arrow) — requests a presigned S3 URL and opens it in a new tab (5-minute expiry), success toast
  - **Delete** (trash) — hard delete (S3 object + DB row + chunks + vectors + chat links), spinner while pending, red hover
- **"Attach from library"** section:
  - library documents not attached to this chat
  - status badge + **Attach** (link, tooltip "Attach to this chat")
- **"Uploading…"** row while an upload is in flight

**Status badges** are shared everywhere: `PROCESSING` amber "Processing", `READY` green "Ready", `FAILED` red "Failed".

---

## 8. Chat screen (`/dashboard/chats/:id`)

**Fixed top bar**

- Sidebar trigger (mobile / collapsed)
- Chat title (skeleton while loading, falls back to "Untitled chat")
- In-chat documents popover aligned right

**Document status banner** (only when needed, overlaid so it can't shift the conversation)

- amber spinner: **"N document(s) still processing — answers may be incomplete."**
- red alert: **"N document(s) failed to process — check the documents menu."**

**Message area**

- max-width 2xl column, scrolls internally
- empty chat → same welcome block
- loading → message skeletons
- error → **Retry** ("Something went wrong while loading messages.")
- **User messages**: right-aligned bubble, max 75% width, plain text with preserved line breaks; the in-flight optimistic message uses a shimmer effect
- **Assistant messages**: full width, rendered as Markdown (headings, bold, lists, ordered lists, blockquotes, inline code, fenced code blocks, links opening in a new tab, horizontal rules, tables with horizontal scroll, styled table headers/cells)

**Sending**

- optimistic user bubble + empty assistant placeholder are inserted immediately
- answer tokens append into the assistant bubble as they stream (SSE)
- on success the placeholder is swapped for the real saved message
- on failure the previous message list is restored and the prompt is put back in the composer on the new-chat path

**Scrolling**

- stays pinned to the bottom while you're at the bottom (48px tolerance)
- a ResizeObserver re-pins as content grows (streaming tokens, tables, font reflow)
- scrolling up stops the pinning
- a floating **scroll-to-bottom** round button appears when you're not at the bottom
- jumps instantly (no animation) on initial load and when reduced motion is requested

**Composer** — same composer as §6, fixed to the bottom.

---

## 9. Feedback & error handling

- Custom toast system (sonner-based) with types: success, error, warning, info, default.
- Toasts support title, description, an action button (e.g. **Retry**), a cancel button (e.g. **Dismiss**), duration, and a close ✕.
- Axios interceptor surfaces API failures as error toasts.
- API error envelope is consistent: `{ status, error: { code, message }, meta }`; success is `{ status, data, message, error: null }`.
- Document failures carry an `errorCode` (`INVALID_JOB_DATA`, `DOCUMENT_NOT_FOUND`, `S3_DOWNLOAD_FAILED`, `PDF_PARSE_FAILED`, `EMBEDDING_FAILED`, `CHUNKING_FAILED`, `SOMETHING_WENT_WRONG`) and a human-readable message shown in the documents popover.

---

## 10. Backend capabilities (API surface)

All under `/api/v1`, all `authMiddleware`-protected unless noted.

| Method | Path                                            | Purpose                                       |
| ------ | ----------------------------------------------- | --------------------------------------------- |
| GET    | `/chats`                                        | List the user's chats                         |
| POST   | `/chats`                                        | Create a chat                                 |
| GET    | `/chats/:id`                                    | Get one chat                                  |
| PATCH  | `/chats/:id`                                    | Rename a chat                                 |
| DELETE | `/chats/:id`                                    | Delete a chat                                 |
| GET    | `/chats/:chatId/messages`                       | Message history (scoped by chat owner)        |
| POST   | `/chats/:chatId/messages`                       | Send a message, blocking answer               |
| POST   | `/chats/:chatId/messages/stream`                | Send a message, SSE streamed answer           |
| POST   | `/chats/:chatId/documents`                      | Multipart upload (`files`)                    |
| GET    | `/chats/:chatId/documents`                      | Documents attached to a chat                  |
| POST   | `/chats/:chatId/documents/attach`               | Attach a library document                     |
| DELETE | `/chats/:chatId/documents/:documentId/detach`   | Detach (keep the file)                        |
| GET    | `/chats/:chatId/documents/:documentId`          | Get one document                              |
| DELETE | `/chats/:chatId/documents/:documentId`          | Hard delete                                   |
| POST   | `/chats/:chatId/documents/:documentId/download` | Presigned download URL                        |
| GET    | `/documents`                                    | The user's whole document library             |
| —      | `/api/auth/*`                                   | better-auth (session, signup, signin, verify) |

**Upload rules:** multer memory storage, PDF MIME only, otherwise `AppError("Only PDF files are allowed!")`.

**S3 layout:** `users/{userId}/{documentId}.pdf`; presigned GET links expire in 5 minutes.

---

## 11. Ingestion pipeline (worker)

Queue `document-queue`, up to 3 concurrent jobs, 3 attempts with exponential backoff starting at 3s.

1. **Download** the PDF from S3.
2. **Parse** with `pdf-parse` (`getText()`).
3. **Clean** — strip nulls and control characters, drop `\r`, collapse runs of spaces/tabs, collapse 3+ newlines to 2, trim.
4. **Reject empty text** as non-retryable (`PDF_PARSE_FAILED`).
5. **Chunk** with `RecursiveCharacterTextSplitter`, size 1000, overlap 200.
6. **Embed** with `Xenova/all-MiniLM-L6-v2` (quantized `q8`, mean pooling, normalized → 384 dimensions).
7. **Bulk insert** chunks with a raw SQL `INSERT … ::vector` (the vector column is never touched through normal Prisma calls).
8. **Mark `READY`**.

**Failure behavior**

- `NonRetryableError` → document marked `FAILED` immediately, BullMQ retries skipped.
- `RetryableError` / unknown → document stays `PROCESSING` with the error recorded, job is retried.
- On final attempt failure → `FAILED` with `errorCode`/`errorMessage` for the UI.

---

## 12. Retrieval & answer generation (RAG)

- The question is embedded with the same model.
- Cosine similarity (`<=>`) over `document_chunk`, joined to `chat_document` and `document`, filtered to `chatId` and `document.status = 'READY'`, ordered nearest-first, **`LIMIT 5`**.
- Chunks are labelled `[context 1] … [context 5]`.
- Conversation history = the last 10 messages (excluding the just-saved user message), formatted `User:` / `Assistant:`.
- Gemini receives a system-style prompt that instructs it to:
  - answer only from the supplied context, never outside knowledge
  - resolve follow-ups ("it", "that", "tell me again", "the second point") against history
  - refuse honestly when the answer isn't present, say what the documents _do_ cover, and suggest a rephrase
  - never invent facts, numbers, quotes, or sources
  - guide users on product questions (how to upload, etc.)
- Answer streams back over SSE; the complete text is persisted as the assistant message.

---

## 13. Data model

- **User** — better-auth managed.
- **Chat** — `id`, `title`, `userId`, timestamps.
- **ChatMessage** — `chatId`, `role` (`USER` / `ASSISTANT`), `message`, timestamps.
- **Document** — `userId`, `originalName`, `storageKey`, `mimeType`, `size`, `status` (`PROCESSING`/`READY`/`FAILED`), `errorCode`, `errorMessage`, timestamps.
- **ChatDocument** — composite PK `[chatId, documentId]`, cascade deletes both ways.
- **DocumentChunk** — `documentId`, `content`, `chunkIndex`, `embedding` (`Unsupported("vector")`), timestamps.

Deleting a document cascades its chunks and chat links; deleting a user cascades documents and chats.

---

## 14. Run & environment (current)

- `pnpm dev` = start Postgres + Redis in Docker → generate Prisma client → push schema → run web + API + worker.
- `docker/init.sql` enables the `vector` extension on first DB boot.
- Frontend env lives in `apps/web/.env` (`NEXT_PUBLIC_BACKEND_URL`, `NEXT_PUBLIC_FRONTEND_URL`).
- Backend env lives in root `.env.local` (auth secret/URL, `DATABASE_URL`, `REDIS_URL`, AWS, Gemini, optional OAuth/SMTP).
- Ports: **3000** web, **8000** API, **5432** Postgres, **6379** Redis.
- `AWS_REGION` is required just to boot (the S3 client throws `Region is missing`).
- Uploads need `AWS_S3_*`; chat needs `GOOGLE_GEMINI_API_KEY`; social login needs the provider keys.

---

## 15. What exists vs. what doesn't (current stage)

**Working end to end:** auth + verification, OAuth hooks, chat CRUD (create/list/rename/delete), PDF upload, async ingestion with retries and visible status, chunked embeddings in pgvector, multi-document retrieval, streamed grounded answers, refusal behavior, Markdown rendering, document library with attach/detach/download/hard delete, status banners, optimistic + streaming chat UX, one-command local run.

**Not built yet:**

- **Citations** — answers don't return document name/page/snippet; chunks have no page number.
- **Document versioning** — re-uploading creates a second document; old chunks remain retrievable.
- **Table-aware extraction** — `getText()` flattens tables.
- **Relevance threshold / reranking** — always takes top 5, no similarity floor.
- **Prompt-injection defenses** — document text isn't delimited as untrusted.
- **Tenant-isolation audit** — message send/stream and upload paths don't verify chat ownership via `userId`.
- **Upload limits, rate limiting**, automated tests, deployed URL.
- **Sidebar search** — input rendered but not wired.
- **README narrative, AI-usage write-up, demo video** (submission deliverables).
