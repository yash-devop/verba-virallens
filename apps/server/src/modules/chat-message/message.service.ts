import { Prisma } from "@repo/db";
import { getEmbeddings } from "@repo/embeddings";
import { AppError } from "../../middlewares/error.middleware";
import { ChatService } from "../chat/chat.service";
import { LLMService, SMALL_TALK_SYSTEM_INSTRUCTION } from "../llm/llm.service";
import { isShortFollowUp, isSmallTalk } from "./lib/intent";
import {
  buildCitations,
  buildDocumentContext,
  buildHistoryString,
} from "./lib/prompt";
import { Citation } from "./lib/types";
import { MessageRepository } from "./message.repository";

const MAX_COSINE_DISTANCE = 0.7;
const MAX_CONTEXT_CHUNKS = 5;
const VECTOR_CANDIDATES = 20;

const NO_CONTEXT_REFUSAL =
  "I couldn't find anything relevant enough in the attached documents to answer that. Try rephrasing the question, or upload a document that covers it.";

export const ChatMessageService = {
  selectContextChunks: async (
    chatId: string,
    userId: string,
    searchText: string,
  ) => {
    const [embedding] = await getEmbeddings([searchText]);
    const queryVector = `[${embedding.join(",")}]`;

    const candidates = await MessageRepository.findClosestChunks(
      chatId,
      userId,
      queryVector,
      VECTOR_CANDIDATES,
    );

    return candidates
      .filter((chunk) => chunk.distance <= MAX_COSINE_DISTANCE)
      .slice(0, MAX_CONTEXT_CHUNKS);
  },
  prepareAnswer: async (
    chatId: string,
    userId: string,
    role: Prisma.MessageRole,
    message: string,
  ) => {
    const chatMessage = await MessageRepository.createMessage({
      chatId,
      role,
      message,
    });

    if (isSmallTalk(message)) {
      return {
        chatMessage,
        citations: [] as Citation[],
        hasContext: false,
        isSmallTalk: true,
        systemInstruction: SMALL_TALK_SYSTEM_INSTRUCTION,
        prompt: message,
      };
    }

    const previousUserMessage = await MessageRepository.findPreviousUserMessage(
      chatId,
      chatMessage.id,
    );

    const searchText =
      previousUserMessage && isShortFollowUp(message)
        ? `${previousUserMessage.message}\n${message}`
        : message;

    let contextChunks = await ChatMessageService.selectContextChunks(
      chatId,
      userId,
      searchText,
    );

    if (contextChunks.length === 0 && searchText !== message) {
      contextChunks = await ChatMessageService.selectContextChunks(
        chatId,
        userId,
        message,
      );
    }

    const recentMessages = await MessageRepository.findRecentMessages(
      chatId,
      11,
    );

    const historyMessages = recentMessages
      .filter((entry) => entry.id !== chatMessage.id)
      .reverse()
      .slice(-10);

    const { systemInstruction, prompt } = LLMService.generateSafePrompt(
      buildDocumentContext(contextChunks),
      buildHistoryString(historyMessages),
      message,
    );

    return {
      chatMessage,
      citations: buildCitations(contextChunks),
      hasContext: contextChunks.length > 0,
      isSmallTalk: false,
      systemInstruction,
      prompt,
    };
  },
  sendMessage: async (
    chatId: string,
    userId: string,
    role: Prisma.MessageRole,
    message: string,
  ) => {
    try {
      const {
        chatMessage,
        citations,
        hasContext,
        isSmallTalk,
        prompt,
        systemInstruction,
      } = await ChatMessageService.prepareAnswer(chatId, userId, role, message);

      if (isSmallTalk) {
        const reply = await LLMService.generateAnswer(
          prompt,
          systemInstruction,
        );

        const assistantMessage = await MessageRepository.createMessage({
          chatId,
          role: "ASSISTANT",
          message: reply,
          citations: [],
        });

        return {
          data: {
            chatMessage,
            assistantMessage,
            citations,
            llmresponse: reply,
            title: null,
          },
          message: "Message sent successfully",
        };
      }

      if (!hasContext) {
        const title = await ChatService.autoGenerateTitle(
          chatId,
          userId,
          message,
        );

        const assistantMessage = await MessageRepository.createMessage({
          chatId,
          role: "ASSISTANT",
          message: NO_CONTEXT_REFUSAL,
          citations: [],
        });

        return {
          data: {
            chatMessage,
            assistantMessage,
            citations,
            llmresponse: NO_CONTEXT_REFUSAL,
            title,
          },
          message: "Message sent successfully",
        };
      }

      const llmresponse = await LLMService.generateAnswer(
        prompt,
        systemInstruction,
      );

      const assistantMessage = await MessageRepository.createMessage({
        chatId,
        role: "ASSISTANT",
        message: llmresponse,
        citations,
      });

      const title = await ChatService.autoGenerateTitle(
        chatId,
        userId,
        message,
      );

      return {
        data: {
          chatMessage,
          assistantMessage,
          citations,
          llmresponse,
          title,
        },
        message: "Message sent successfully",
      };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError("Chat message creation failed", 400, "FAILED");
    }
  },
  streamAnswer: async (
    chatId: string,
    userId: string,
    role: Prisma.MessageRole,
    message: string,
    onToken: (delta: string) => void,
    onCitations: (citations: Citation[]) => void,
    onTitle: (title: string) => void,
  ) => {
    try {
      const {
        chatMessage,
        citations,
        hasContext,
        isSmallTalk,
        prompt,
        systemInstruction,
      } = await ChatMessageService.prepareAnswer(chatId, userId, role, message);

      const titleTask = !isSmallTalk
        ? ChatService.autoGenerateTitle(chatId, userId, message)
            .then((title) => {
              if (title) onTitle(title);
              return title;
            })
            .catch(() => null)
        : Promise.resolve<string | null>(null);

      if (isSmallTalk) {
        onCitations(citations);

        let fullText = "";
        for await (const delta of LLMService.generateAnswerStream(
          prompt,
          systemInstruction,
        )) {
          fullText += delta;
          onToken(delta);
        }

        if (!fullText.trim()) {
          throw new AppError("Gemini returned no answer.", 502, "FAILED");
        }

        const assistantMessage = await MessageRepository.createMessage({
          chatId,
          role: "ASSISTANT",
          message: fullText,
          citations: [],
        });

        return {
          data: {
            chatMessage,
            assistantMessage,
            citations,
            llmresponse: fullText,
            title: null,
          },
          message: "Message sent successfully",
        };
      }

      if (!hasContext) {
        onCitations(citations);
        onToken(NO_CONTEXT_REFUSAL);

        const assistantMessage = await MessageRepository.createMessage({
          chatId,
          role: "ASSISTANT",
          message: NO_CONTEXT_REFUSAL,
          citations: [],
        });

        return {
          data: {
            chatMessage,
            assistantMessage,
            citations,
            llmresponse: NO_CONTEXT_REFUSAL,
            title: await titleTask,
          },
          message: "Message sent successfully",
        };
      }

      onCitations(citations);

      let fullText = "";
      for await (const delta of LLMService.generateAnswerStream(
        prompt,
        systemInstruction,
      )) {
        fullText += delta;
        onToken(delta);
      }

      if (!fullText.trim()) {
        throw new AppError("Gemini returned no answer.", 502, "FAILED");
      }

      const assistantMessage = await MessageRepository.createMessage({
        chatId,
        role: "ASSISTANT",
        message: fullText,
        citations,
      });

      return {
        data: {
          chatMessage,
          assistantMessage,
          citations,
          llmresponse: fullText,
          title: await titleTask,
        },
        message: "Message sent successfully",
      };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError("Chat message creation failed", 400, "FAILED");
    }
  },
  getMessages: async (chatId: string) => {
    try {
      const chatMessage = await MessageRepository.findMessages(chatId);

      return { data: chatMessage, message: "Messages fetched successfully" };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError("Error while fetching chat messages", 400, "FAILED");
    }
  },
};
