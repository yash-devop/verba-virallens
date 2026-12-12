import { Prisma } from "@repo/db";
import { AppError } from "../../middlewares/error.middleware";
import { LLMService } from "../llm/llm.service";
import { ChatRepository } from "./chat.repository";
import {
  buildFallbackTitle,
  isPlaceholderTitle,
  normalizeGeneratedTitle,
} from "./lib/title";

export const ChatService = {
  createChat: async (title: string, userId: string) => {
    try {
      const data = await ChatRepository.createChat(title, userId);
      return { data, message: "Chat created successfully" };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError("Chat Creation failed", 400, "FAILED");
    }
  },
  getChats: async (userId: string) => {
    try {
      const data = await ChatRepository.findChatsByUser(userId);
      return { data, message: "Chats fetched successfully" };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError("Error while fetching all chats", 400, "FAILED");
    }
  },
  getChat: async (chatId: string, userId: string) => {
    try {
      const data = await ChatRepository.findChatById(chatId, userId);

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
      const chat = await ChatRepository.findChatById(chatId, userId);

      if (!chat) {
        throw new AppError(
          `No Chat Data for ${chatId} found`,
          404,
          "NOT_FOUND",
        );
      }

      const data = await ChatRepository.renameChat(chatId, title);
      return { data, message: "Chat renamed successfully" };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError("Error while renaming chat", 400, "FAILED");
    }
  },
  deleteChat: async (chatId: string, userId: string) => {
    try {
      const chat = await ChatRepository.findChatById(chatId, userId);

      if (!chat) {
        throw new AppError(
          `No Chat Data for ${chatId} found`,
          404,
          "NOT_FOUND",
        );
      }

      await ChatRepository.deleteChat(chatId);
      return { data: chat, message: "Chat deleted successfully" };
    } catch (error) {
      if (error instanceof AppError) throw error;
      if (error instanceof Prisma.Prisma.PrismaClientKnownRequestError) {
        throw error;
      }
      throw new AppError("Error while deleting chat", 400, "FAILED");
    }
  },
  autoGenerateTitle: async (
    chatId: string,
    userId: string,
    firstQuestion: string,
  ) => {
    const chat = await ChatRepository.findTitle(chatId, userId);

    if (!chat || !isPlaceholderTitle(chat.title)) return null;

    let title: string | null = null;
    try {
      title = normalizeGeneratedTitle(
        await LLMService.generateChatTitle(firstQuestion),
      );
    } catch {
      title = null;
    }

    if (!title) title = buildFallbackTitle(firstQuestion);
    if (!title) return null;

    try {
      const { count } = await ChatRepository.updateTitleIfCurrent(
        chatId,
        userId,
        chat.title,
        title,
      );
      return count > 0 ? title : null;
    } catch {
      return null;
    }
  },
};
