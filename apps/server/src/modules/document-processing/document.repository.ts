import { Prisma, prisma } from "@repo/db";

export const DocumentRepository = {
  findChatForUser: (
    chatId: string,
    userId: string,
  ): Promise<{ id: string } | null> =>
    prisma.chat.findFirst({
      where: {
        id: chatId,
        userId,
      },
      select: { id: true },
    }),
  findLatestVersion: (
    userId: string,
    originalName: string,
  ): Promise<{ version: number } | null> =>
    prisma.document.findFirst({
      where: {
        userId,
        originalName,
      },
      orderBy: {
        version: "desc",
      },
      select: {
        version: true,
      },
    }),
  createDocument: (data: {
    id: string;
    userId: string;
    chatId: string;
    originalName: string;
    storageKey: string;
    mimeType: string;
    size: number;
    version: number;
  }): Promise<Prisma.Document> => {
    const { chatId, ...document } = data;

    return prisma.document.create({
      data: {
        ...document,
        isLatest: false,
        chats: {
          create: {
            chatId,
          },
        },
      },
    });
  },
  markFailed: (documentId: string): Promise<{ count: number }> =>
    prisma.document.updateMany({
      where: {
        id: documentId,
      },
      data: {
        status: "FAILED",
      },
    }),
  findDocumentsInChat: (
    chatId: string,
    userId: string,
  ): Promise<Prisma.Document[]> =>
    prisma.document.findMany({
      where: {
        userId,
        chats: {
          some: {
            chatId,
          },
        },
      },
    }),
  findDocumentsByUser: (userId: string): Promise<Prisma.Document[]> =>
    prisma.document.findMany({
      where: {
        userId,
      },
      orderBy: {
        createdAt: "desc",
      },
    }),
  findChatAndDocument: (
    chatId: string,
    documentId: string,
    userId: string,
  ): Promise<[Prisma.Chat | null, Prisma.Document | null]> =>
    Promise.all([
      prisma.chat.findFirst({
        where: {
          id: chatId,
          userId,
        },
      }),
      prisma.document.findFirst({
        where: {
          id: documentId,
          userId,
        },
      }),
    ]),
  findDocumentInChat: (
    chatId: string,
    documentId: string,
    userId: string,
  ): Promise<Prisma.Document | null> =>
    prisma.document.findUnique({
      where: {
        id: documentId,
        userId,
        chats: {
          some: {
            chatId,
          },
        },
      },
    }),
  attachDocument: (
    chatId: string,
    documentId: string,
  ): Promise<Prisma.ChatDocument> =>
    prisma.chatDocument.upsert({
      where: {
        chatId_documentId: {
          chatId,
          documentId,
        },
      },
      update: {},
      create: {
        chatId,
        documentId,
      },
    }),
  detachDocument: (
    chatId: string,
    documentId: string,
  ): Promise<Prisma.ChatDocument> =>
    prisma.chatDocument.delete({
      where: {
        chatId_documentId: {
          chatId,
          documentId,
        },
      },
    }),
  deleteDocument: (documentId: string): Promise<Prisma.Document> =>
    prisma.document.delete({
      where: {
        id: documentId,
      },
    }),
};
