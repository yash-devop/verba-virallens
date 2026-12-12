import { Prisma, prisma } from "@repo/db";
import { Citation, ChunkCandidate } from "./lib/types";

export const MessageRepository = {
  createMessage: (data: {
    chatId: string;
    role: Prisma.MessageRole;
    message: string;
    citations?: Citation[];
  }): Promise<Prisma.ChatMessage> =>
    prisma.chatMessage.create({
      data,
    }),
  findPreviousUserMessage: (
    chatId: string,
    excludeId: string,
  ): Promise<{ message: string } | null> =>
    prisma.chatMessage.findFirst({
      where: {
        chatId,
        role: "USER",
        id: { not: excludeId },
      },
      orderBy: { createdAt: "desc" },
      select: { message: true },
    }),
  findRecentMessages: (
    chatId: string,
    take: number,
  ): Promise<Prisma.ChatMessage[]> =>
    prisma.chatMessage.findMany({
      where: { chatId },
      orderBy: { createdAt: "desc" },
      take,
    }),
  findMessages: (chatId: string): Promise<Prisma.ChatMessage[]> =>
    prisma.chatMessage.findMany({
      where: {
        chatId,
      },
      orderBy: {
        createdAt: "desc",
      },
    }),
  findClosestChunks: (
    chatId: string,
    userId: string,
    queryVector: string,
    limit: number,
  ): Promise<ChunkCandidate[]> =>
    prisma.$queryRaw<ChunkCandidate[]>`
      SELECT
        dc."id",
        dc."documentId",
        dc."content",
        dc."chunkIndex",
        dc."pageNumber",
        d."originalName",
        d."version",
        dc."embedding" <=> ${queryVector}::vector AS "distance"
      FROM "document_chunk" dc
      INNER JOIN "chat_document" cd ON cd."documentId" = dc."documentId"
      INNER JOIN "document" d ON d."id" = dc."documentId"
      WHERE cd."chatId" = ${chatId}
        AND d."userId" = ${userId}
        AND d."status" = 'READY'
        AND d."isLatest" = true
        AND dc."embedding" IS NOT NULL
      ORDER BY dc."embedding" <=> ${queryVector}::vector ASC
      LIMIT ${limit};
    `,
};
