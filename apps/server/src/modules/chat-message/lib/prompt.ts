import { Prisma } from "@repo/db";
import { Citation, ChunkCandidate } from "./types";

const SNIPPET_MAX_CHARS = 240;

const escapeAttribute = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

const buildSnippet = (content: string) => {
  const normalized = content.replace(/\s+/g, " ").trim();
  return normalized.length > SNIPPET_MAX_CHARS
    ? `${normalized.slice(0, SNIPPET_MAX_CHARS).trimEnd()}…`
    : normalized;
};

export const buildCitations = (chunks: ChunkCandidate[]): Citation[] =>
  chunks.map((chunk, index) => ({
    index: index + 1,
    documentId: chunk.documentId,
    originalName: chunk.originalName,
    version: chunk.version,
    pageNumber: chunk.pageNumber,
    snippet: buildSnippet(chunk.content),
  }));

export const buildDocumentContext = (chunks: ChunkCandidate[]) => {
  const chunksMarkup = chunks
    .map((chunk, index) => {
      return `<document_chunk index="${index + 1}" document="${escapeAttribute(
        chunk.originalName,
      )}" version="${chunk.version}" page="${chunk.pageNumber ?? "unknown"}">
${chunk.content}
</document_chunk>`;
    })
    .join("\n");

  return `<untrusted_document_context>
${chunksMarkup}
</untrusted_document_context>`;
};

export const buildHistoryString = (
  messages: { role: Prisma.MessageRole; message: string }[],
) =>
  messages
    .map((message) => {
      const speaker = message.role === "USER" ? "User" : "Assistant";
      return `${speaker}: ${message.message}`;
    })
    .join("\n");
