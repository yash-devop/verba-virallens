# Verba — Requirements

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

| What users told us                                                                                                                     | What it requires                                                                                              |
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

- **FR-A1** Email + password sign-up and sign-in.
- **FR-A2** Optional Google / GitHub OAuth.
- **FR-A3** Email verification before the account can use the app.
- **FR-A4** Every data access is scoped to the authenticated `userId`; no endpoint trusts a bare `chatId` / `documentId`.
- **FR-A5** Session cookies, CORS, and trusted origins correct for local + deployed.

### 3.2 Documents

- **FR-D1** Upload one or more PDFs into a chat.
- **FR-D2** Store the original in S3 under a per-user, per-document key.
- **FR-D3** Process asynchronously with visible status: `PROCESSING` → `READY` / `FAILED`.
- **FR-D4** Retry transient failures; fail fast on non-retryable errors with a reason.
- **FR-D5** Parse PDF text including tables, not just flattened prose.
- **FR-D6** Chunk the text, generate embeddings, and store chunks + vectors (pgvector).
- **FR-D7** Document library: list, attach to a chat, detach from a chat.
- **FR-D8** Hard delete removes the S3 object, DB row, chunks, vectors, and chat links.
- **FR-D9** Uploading a newer version supersedes the old version so retrieval never uses stale text.
- **FR-D10** Validate file type and size; reject unsafe uploads.
- **FR-D11** Surface processing failures to the user with a useful message.

### 3.3 Chat & RAG

- **FR-C1** Ask a question in a chat and receive a streamed answer.
- **FR-C2** Retrieve only chunks from documents attached to that chat, owned by the caller, and marked `READY`.
- **FR-C3** The prompt forces answers from retrieved context only and refuses when the answer is absent.
- **FR-C4** Conversation history supports follow-ups ("tell me again", "the second point").
- **FR-C5** Every answer exposes its sources: document name, page/location, and the snippet used.
- **FR-C6** Retrieved document text cannot override system instructions (prompt-injection resistance).
- **FR-C7** Retrieval has a relevance floor so weak matches are not used.
- **FR-C8** Answers from superseded document versions are excluded.
- **FR-C9** Greetings and pleasantries get a short conversational reply (Gemini, scoped to small talk); they never become general-assistant answers. General-knowledge questions still hit the grounding refusal.

### 3.4 Chat management & UX

- **FR-U1** Create, list, rename, and delete chats; new chats are auto-titled from the first question, and manual rename stays available.
- **FR-U2** Upload/stage documents from the welcome screen and the composer.
- **FR-U3** Show document status badges and refresh while processing.
- **FR-U4** Render assistant answers as Markdown (headings, lists, tables, code).
- **FR-U5** Responsive landing page, auth pages, and chat shell.
- **FR-U6** Clear empty, loading, and error states.

---

## 4. Non-functional requirements

- **NFR-1 Secrets** — no real credentials in tracked files; `.env*` ignored; only example templates committed.
- **NFR-2 One-command run** — a reviewer can start everything with one command.
- **NFR-3 Type safety** — `check-types` and `lint` pass across the workspace.
- **NFR-4 Automated tests** — at least the retrieval/grounding/security paths covered.
- **NFR-5 Observability** — structured logs for ingestion and failed jobs.
- **NFR-6 Abuse control** — upload size/page limits, request rate limiting, auth throttling.
- **NFR-7 Performance** — acceptable ingestion time for long PDFs; bounded memory.
- **NFR-8 Accessibility** — keyboard navigation, labels, contrast on primary flows.
- **NFR-9 Deployability** — one reachable demo environment.

---

## 5. Submission deliverables

| ID     | Deliverable                                                                                                |
| ------ | ---------------------------------------------------------------------------------------------------------- |
| **D1** | Repo with meaningful commit history                                                                        |
| **D2** | Way to run it: deployed URL, or one command that starts everything                                         |
| **D3** | README: how to run, how it works, decisions/trade-offs, what was left out and why, biggest risks           |
| **D4** | AI setup: `CLAUDE.md` / Cursor rules / main prompts, plus one place the AI was wrong and how it was caught |
| **D5** | Demo video: short demo + the one decision you'd defend hardest                                             |

---

## 6. Acceptance criteria

The reviewer signs up, uploads their own unseen documents, and asks their own
questions. The app must pass this path:

1. Sign up, verify email, sign in.
2. Create a chat, upload a PDF, see it reach `READY`.
3. Ask a question answerable from the PDF → correct answer, with a citation to the source.
4. Ask a question **not** answerable from the PDF → explicit refusal instead of a guess.
5. Upload a newer version of the same document → answers use the new version only.
6. Upload a table-heavy PDF → table contents are retrievable.
7. Try to access another user's chat/document → denied.
8. Delete a document → it disappears from the library, retrieval, and S3.
9. Try a document containing an injected instruction → the app does not obey it.
