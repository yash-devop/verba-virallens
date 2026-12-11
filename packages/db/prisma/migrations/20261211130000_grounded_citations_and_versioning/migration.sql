ALTER TABLE "document"
  ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "isLatest" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "document_chunk" ADD COLUMN "pageNumber" INTEGER;

ALTER TABLE "chat_message" ADD COLUMN "citations" JSONB;

CREATE INDEX "document_userId_originalName_idx" ON "document"("userId", "originalName");

-- Backfill: only the newest document per user/name stays retrievable.
UPDATE "document" d
SET "isLatest" = false
WHERE EXISTS (
  SELECT 1
  FROM "document" newer
  WHERE newer."userId" = d."userId"
    AND newer."originalName" = d."originalName"
    AND newer."createdAt" > d."createdAt"
);
