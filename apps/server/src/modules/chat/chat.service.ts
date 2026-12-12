import { Prisma, prisma } from "@repo/db";
import { AppError } from "../../middlewares/error.middleware";
import { LLMService } from "../llm/llm.service";

const UNTITLED_CHAT_TITLES = new Set(["", "Untitled chat", "Default Chat"]);
const MAX_TITLE_LENGTH = 60;
const FALLBACK_TITLE_WORDS = 8;

const trimToLength = (value: string, max: number) => {
  if (value.length <= max) return value;
  const cut = value.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > 0 ? cut.slice(0, lastSpace) : cut).trimEnd();
};

const normalizeTitle = (raw: string) =>
  trimToLength(
    raw
      .replace(/\s+/g, " ")
      .replace(/^["'`\s]+|["'`\s]+$/g, "")
      .replace(/[.!?:;,]+$/, "")
      .trim(),
    MAX_TITLE_LENGTH,
  );

const fallbackTitle = (question: string) => {
  const words = question.trim().split(/\s+/).slice(0, FALLBACK_TITLE_WORDS);
  return normalizeTitle(words.join(" "));
};

export const ChatService = {
  createChat: async (title: string, userId: string) => {
    try {
      const data = await prisma.chat.create({
        data: {
          title,
          userId,
        },
      });
      return { data, message: "Chat created successfully" };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError("Chat Creation failed", 400, "FAILED");
    }
  },
  autoGenerateTitle: async (
    chatId: string,
    userId: string,
    firstQuestion: string,
  ) => {
    const chat = await prisma.chat.findFirst({
      where: { id: chatId, userId },
      select: { title: true },
    });

    if (!chat || !UNTITLED_CHAT_TITLES.has(chat.title.trim())) return null;

    let title: string | null = null;
    try {
      title = normalizeTitle(await LLMService.generateChatTitle(firstQuestion));
    } catch {
      title = null;
    }

    if (!title) title = fallbackTitle(firstQuestion);
    if (!title) return null;

    try {
      const { count } = await prisma.chat.updateMany({
        where: { id: chatId, userId, title: chat.title },
        data: { title },
      });
      return count > 0 ? title : null;
    } catch {
      return null;
    }
  },
  getChats: async (userId: string) => {
    try {
      const data = await prisma.chat.findMany({
        where: {
          userId,
        },
      });
      return { data, message: "Chats fetched successfully" };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError("Error while fetching all chats", 400, "FAILED");
    }
  },
  getChat: async (chatId: string, userId: string) => {
    try {
      const data = await prisma.chat.findUnique({
        where: {
          id: chatId,
          userId,
        },
      });

      if (!data) {
        throw new AppError(
          `No Chat Data for ${chatId} found`,
          404,
          "NOT_FOUND",
        );
      }
      return { data, message: "Chat fetched successfully" };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError("Error while fetching chat", 400, "FAILED");
    }
  },
  renameChat: async (chatId: string, title: string, userId: string) => {
    try {
      const data = await prisma.chat.findUnique({
        where: {
          id: chatId,
          userId,
        },
      });

      if (!data) {
        throw new AppError(
          `No Chat Data for ${chatId} found`,
          404,
          "NOT_FOUND",
        );
      }

      return {
        data: await prisma.chat.update({
          where: {
            id: chatId,
          },
          data: {
            title,
          },
        }),
        message: "Chat renamed successfully",
      };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError("Error while renaming chat", 400, "FAILED");
    }
  },
  deleteChat: async (chatId: string, userId: string) => {
    try {
      const data = await prisma.chat.findUnique({
        where: {
          id: chatId,
          userId,
        },
      });

      if (!data) {
        throw new AppError(
          `No Chat Data for ${chatId} found`,
          404,
          "NOT_FOUND",
        );
      }

      await prisma.chat.delete({
        where: {
          id: chatId,
        },
      });

      return { data, message: "Chat deleted successfully" };
    } catch (error) {
      if (error instanceof AppError) throw error;
      if (error instanceof Prisma.Prisma.PrismaClientKnownRequestError) {
        throw error;
      }
      throw new AppError("Error while deleting chat", 400, "FAILED");
    }
  },
};
