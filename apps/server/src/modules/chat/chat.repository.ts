import { Prisma, prisma } from "@repo/db";

export const ChatRepository = {
  createChat: (title: string, userId: string): Promise<Prisma.Chat> =>
    prisma.chat.create({
      data: {
        title,
        userId,
      },
    }),
  findChatsByUser: (userId: string): Promise<Prisma.Chat[]> =>
    prisma.chat.findMany({
      where: {
        userId,
      },
    }),
  findChatById: (chatId: string, userId: string): Promise<Prisma.Chat | null> =>
    prisma.chat.findUnique({
      where: {
        id: chatId,
        userId,
      },
    }),
  renameChat: (chatId: string, title: string): Promise<Prisma.Chat> =>
    prisma.chat.update({
      where: {
        id: chatId,
      },
      data: {
        title,
      },
    }),
  deleteChat: (chatId: string): Promise<Prisma.Chat> =>
    prisma.chat.delete({
      where: {
        id: chatId,
      },
    }),
  findTitle: (
    chatId: string,
    userId: string,
  ): Promise<{ title: string } | null> =>
    prisma.chat.findFirst({
      where: { id: chatId, userId },
      select: { title: true },
    }),
  updateTitleIfCurrent: (
    chatId: string,
    userId: string,
    currentTitle: string,
    title: string,
  ): Promise<{ count: number }> =>
    prisma.chat.updateMany({
      where: { id: chatId, userId, title: currentTitle },
      data: { title },
    }),
};
