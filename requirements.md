# Verba — Requirements, Decisions & Status

Source: **ViralLens Take-Home — "Chat With Your Documents"**.

> Build an app where anyone can sign up, upload their own documents and chat with
> them, using retrieval-augmented generation (RAG). Ship the first version you
> would actually put in front of real users.

---

## 1. Product goal

A private, document-grounded assistant. A user signs up, uploads their own PDFs,
and asks questions in plain language. Answers must come **only** from those
documents, and the user must be able to **verify where each answer came from**.

Core promise: **a wrong answer is worse than no answer.**

---

## 2. User needs → requirements

| What users told us                                                                                                                     | What it becomes                                                                                               |
| -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| "I make real decisions based on these answers. A wrong answer is worse than no answer, and I need to see where each answer came from." | Grounded answers, explicit refusal when the docs don't contain the answer, and citations to the exact source. |
| "My documents are private. Nobody else should ever see them, or anything taken from them."                                             | Strict per-user isolation on every read/write path; no cross-tenant retrieval.                                |
| "I often upload a newer version of a document. I can't have answers coming from the old one."                                          | Document versioning: a newer upload supersedes the old one for retrieval.                                     |
| "My files are long PDFs full of tables, not neat text."                                                                                | Parsing that preserves table structure well enough to retrieve and cite.                                      |
| "Half my documents were written by other people. I don't always know what's in them."                                                  | Treat document text as untrusted; resist prompt injection; never let document content override system rules.  |
| "When I delete something, I expect it to be gone."                                                                                     | Hard delete: object storage, database row, chunks, vectors, and chat links.                                   |

---

## 3. Functional requirements

### 3.1 Authentication & accounts

- **FR-A1** Email + password sign-up and sign-in. ✅
- **FR-A2** Optional Google / GitHub OAuth. 🟡
- **FR-A3** Email verification before the account can use the app. ✅
- **FR-A4** Every data access is scoped to the authenticated `userId`; no endpoint trusts a bare `chatId` / `documentId`. 🟡
- **FR-A5** Session cookies, CORS, and trusted origins correct for local + deployed. ✅

### 3.2 Documents

- **FR-D1** Upload one or more PDFs into a chat. ✅
- **FR-D2** Store the original in S3 under a per-user, per-document key. ✅
- **FR-D3** Process asynchronously with visible status: `PROCESSING` → `READY` / `FAILED`. ✅
- **FR-D4** Retry transient failures; fail fast on non-retryable errors with a reason. ✅
- **FR-D5** Parse PDF text (including tables as well as plain prose). 🟡
- **FR-D6** Chunk the text, generate embeddings, and store chunks + vectors (pgvector). ✅
- **FR-D7** Document library: list, attach to a chat, detach from a chat. ✅
- **FR-D8** Hard delete removes the S3 object, DB row, chunks, vectors, and chat links. ✅
- **FR-D9** Uploading a newer version supersedes the old version so retrieval never uses stale text. ❌
- **FR-D10** Validate file type and size; reject unsafe uploads. 🟡
- **FR-D11** Surface processing failures to the user with a useful message. ✅

### 3.3 Chat & RAG

- **FR-C1** Ask a question in a chat and receive a streamed answer. ✅
- **FR-C2** Retrieve only chunks from documents attached to that chat and marked `READY`. ✅
- **FR-C3** The prompt forces answers from retrieved context only and refuses when the answer is absent. ✅
- **FR-C4** Conversation history supports follow-ups ("tell me again", "the second point"). ✅
- **FR-C5** Every answer exposes its sources: document name, page/location, and the snippet used. ❌
- **FR-C6** Retrieved document text cannot override system instructions (prompt-injection resistance). ❌
- **FR-C7** Retrieval has a relevance floor / reranking so weak matches are not used. ❌
- **FR-C8** Answers from superseded document versions are excluded. ❌ (depends on FR-D9)

### 3.4 Chat management & UX

- **FR-U1** Create, list, rename, and delete chats. ✅
- **FR-U2** Upload/stage documents from the welcome screen and the composer. ✅
- **FR-U3** Show document status badges and refresh while processing. ✅
- **FR-U4** Render assistant answers as Markdown (headings, lists, tables, code). ✅
- **FR-U5** Responsive landing page, auth pages, and chat shell. ✅
- **FR-U6** Clear empty, loading, and error states. 🟡

---

## 4. Non-functional requirements

- **NFR-1 Secrets** — no real credentials in tracked files; `.env*` ignored; only example templates committed. ✅
- **NFR-2 One-command run** — a reviewer can start everything with one command. ✅
- **NFR-3 Type safety** — `check-types` and `lint` pass across the workspace. ✅
- **NFR-4 Automated tests** — at least the retrieval/grounding/security paths covered. ❌
- **NFR-5 Observability** — structured logs for ingestion and failed jobs. 🟡 (console logs only)
- **NFR-6 Abuse control** — upload size/page limits, request rate limiting, auth throttling. ❌
- **NFR-7 Performance** — acceptable ingestion time for long PDFs; bounded memory. 🟡
- **NFR-8 Accessibility** — keyboard navigation, labels, contrast on primary flows. 🟡 (not audited)
- **NFR-9 Deployed URL** — a reachable demo environment. ❌ (none recorded)

---

## 5. Submission deliverables

| ID     | Deliverable                                                                                                | Status                                               |
| ------ | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| **D1** | Repo with meaningful commit history                                                                        | ✅ (15 logical commits)                              |
| **D2** | Way to run it: deployed URL or one command                                                                 | ✅ one command (`pnpm dev`); ❌ no deployed URL      |
| **D3** | README: how to run, how it works, decisions/trade-offs, what was left out and why, biggest risks           | 🟡 run instructions done; narrative sections missing |
| **D4** | AI setup: `CLAUDE.md` / Cursor rules / main prompts, plus one place the AI was wrong and how it was caught | ❌ (only `AGENTS.md`; `LEARN.md` has one bullet)     |
| **D5** | Demo video: short demo + the one decision you'd defend hardest                                             | ❌                                                   |

---

## 6. Acceptance tests the reviewer will run

They will sign up, upload **their own unseen documents**, and ask their own
questions. Minimum passing path:

1. Sign up, verify email, sign in.
2. Create a chat, upload a PDF, see it reach `READY`.
3. Ask a question answerable from the PDF → answer is correct and cites the source.
4. Ask a question **not** answerable from the PDF → app says it doesn't know instead of guessing.
5. Upload a newer version of the same document → answers use the new version only.
6. Upload a table-heavy PDF → table contents are retrievable.
7. Try to access another user's chat/document → denied.
8. Delete a document → it disappears from the library, retrieval, and S3.
9. Try a document containing an injected instruction → app does not obey it.

---

## 7. Current status at a glance

**Stage: functional MVP is built; trust/provenance features and submission docs are the gap.**

| Area                                                             | State                 |
| ---------------------------------------------------------------- | --------------------- |
| Auth (email/password, verification, OAuth hooks)                 | Working               |
| Upload → S3 → queue → parse → chunk → embed → pgvector → `READY` | Working               |
| Retrieval + grounded, streamed answers                           | Working               |
| Chat + document UX (stage, attach, detach, delete, status)       | Working               |
| **Citations / "where did this come from"**                       | **Missing**           |
| **Document versioning / stale-answer prevention**                | **Missing**           |
| **Table-aware extraction**                                       | **Weak**              |
| **Prompt-injection resistance**                                  | **Missing**           |
| **Strict tenant isolation on chat/message/upload paths**         | **Gap — needs audit** |
| Automated tests                                                  | Missing               |
| README narrative (how it works / decisions / not built / risks)  | Missing               |
| AI setup write-up + "where AI was wrong"                         | Missing               |
| Demo video                                                       | Missing               |
| Deployed URL                                                     | Missing               |

### Known implementation gaps (evidence)

- `apps/server/src/modules/chat-message/message.service.ts` loads a chat by
  `id` only (no `userId`) and never passes the caller's `userId` for
  `sendMessage` / `streamAnswer`, so possession of a `chatId` is enough to read
  context and append messages. Violates FR-A4.
- `DocumentService.uploadDocuments` creates the `chat_document` link without
  verifying the chat belongs to the uploader. Violates FR-A4.
- Retrieval selects `id, documentId, content, chunkIndex, distance` and builds
  `[context N]` blocks, but the response/UI never expose the document name or
  page. Violates FR-C5.
- `DocumentChunk` stores only `content`, `chunkIndex`, `embedding` — no page
  number, so page-level citations are not currently possible without a schema
  change.
- `pdf-parse` `getText()` is used directly; table structure is flattened.
- No version/replacement field on `Document`; re-upload creates a second
  document. Violates FR-D9.
- No relevance threshold: always takes the top 5 chunks. Violates FR-C7.
- Multer accepts any PDF with no size/page limit and logs the file object.
  Violates FR-D10/NFR-6.
- No `*.test.*` files anywhere. Violates NFR-4.

---

## 8. Decisions to make (and document in the README)

1. **Citations format** — inline markers `[1]` linked to a source card (document
   - page + snippet), or a sources list under each answer? Recommendation:
     inline markers + expandable source drawer.
2. **Versioning model** — same `originalName` supersedes the previous document,
   or an explicit "new version" action? Recommendation: explicit, with a
   `version` / `supersededById` field and retrieval filtered to the latest
   READY version.
3. **Table handling** — upgrade the parser (e.g. layout-aware extraction) vs.
   accept text loss and document the limitation. Given the brief explicitly
   calls out tables, this is likely worth solving.
4. **Refusal threshold** — similarity floor + "I don't know" path. A wrong answer
   is worse than no answer, so a conservative floor is defensible.
5. **Prompt injection** — instruction hierarchy in the system prompt, delimit
   context as untrusted data, and never let document text request actions.
6. **Testing scope** — prioritize retrieval scoping (tenant isolation), grounding
   refusal, delete cleanup, and versioning over broad UI tests.
7. **What NOT to build (and say why)** — e.g. multi-format ingestion (DOCX,
   images/OCR), team workspaces/sharing, fine-tuning, real-time collaboration.

---

## 9. Recommended next steps (in order)

1. **Fix tenant isolation** on message + upload paths (security first).
2. **Add citations**: store page numbers during parsing, return source metadata
   with each answer, render source cards in the UI.
3. **Add document versioning** so only the latest version is retrieved.
4. **Improve table extraction** and verify with a table-heavy PDF.
5. **Add a relevance floor + refusal behavior**, then test with unanswerable
   questions.
6. **Add prompt-injection defenses** and a test document containing an injected
   instruction.
7. **Write the README narrative**: architecture, decisions/trade-offs, not built,
   risks.
8. **Write the AI setup doc** (`AGENTS.md` can be the base) incl. one concrete
   "AI was wrong" example and how it was caught.
9. **Record the demo video**: end-to-end demo + the single decision you'd defend
   hardest.
10. **Deploy** (or confirm the one-command path is enough) and put the URL in the
    README.
