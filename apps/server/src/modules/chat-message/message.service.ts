import { Prisma, prisma } from "@repo/db";
import { getEmbeddings } from "@repo/embeddings";
import { AppError } from "../../middlewares/error.middleware";
import { ChatService } from "../chat/chat.service";
import { LLMService, SMALL_TALK_SYSTEM_INSTRUCTION } from "../llm/llm.service";

const MAX_COSINE_DISTANCE = 0.7;
const LEXICAL_MAX_COSINE_DISTANCE = 0.85;
const MAX_CONTEXT_CHUNKS = 5;
const VECTOR_CANDIDATES = 20;
const LEXICAL_CANDIDATES = 10;
const SNIPPET_MAX_CHARS = 240;

const NO_CONTEXT_REFUSAL =
  "I couldn't find anything relevant enough in the attached documents to answer that. Try rephrasing the question, or upload a document that covers it.";

export type Citation = {
  index: number;
  documentId: string;
  originalName: string;
  version: number;
  pageNumber: number | null;
  snippet: string;
};

interface ChunkCandidate {
  id: string;
  documentId: string;
  originalName: string;
  version: number;
  pageNumber: number | null;
  content: string;
  chunkIndex: number;
  distance: number;
}

const assertChatAccess = async (chatId: string, userId: string) => {
  const chat = await prisma.chat.findFirst({
    where: {
      id: chatId,
      userId,
    },
    select: { id: true },
  });

  if (!chat) {
    throw new AppError("Chat not found.", 404, "NOT_FOUND");
  }
};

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

const FOLLOW_UP_PATTERN =
  /^(more|and|so|then|also|why|ok|okay|it|that|this|them)\b|^(tell me more|describe|explain|go on|continue|elaborate|expand|details?)\b/i;

const isShortFollowUp = (message: string) =>
  FOLLOW_UP_PATTERN.test(message.trim());

const SMALL_TALK_PATTERNS = [
  /^(hi+|hey+|hello+|yo|sup)( there)?( how are (you|u|ya)( doing)?( today| tonight)?)?$/,
  /^good (morning|afternoon|evening|night)( how are (you|u|ya))?$/,
  /^(how are (you|u|ya)|how's it going|how is it going|how are things|how have you been|what's up|whats up|how do you do)( doing)?( today| tonight)?$/,
  /^(nice|pleased|good) to (meet|see) you$/,
  /^(thanks|thank you|thx|ty|cheers)( a lot| so much| very much)?$/,
  /^(bye|goodbye|good bye|see you|see ya|take care|later)$/,
  /^(who are you|what are you|what can you do|what do you do)$/,
  /^(ok|okay|cool|great|nice|got it|sounds good|perfect)$/,
];

const MAX_SMALL_TALK_LENGTH = 120;

const isSmallTalk = (message: string) => {
  const normalized = message
    .toLowerCase()
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, " ")
    .replace(/[!.?,;:~…]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!normalized || normalized.length > MAX_SMALL_TALK_LENGTH) return false;

  return SMALL_TALK_PATTERNS.some((pattern) => pattern.test(normalized));
};

const buildLexicalQuery = (text: string) => {
  const tokens = Array.from(
    new Set(
      (text.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter(
        (token) => token.length >= 3,
      ),
    ),
  ).slice(0, 12);

  return tokens.length > 0 ? tokens.join(" | ") : null;
};

const selectContextChunks = async (
  chatId: string,
  userId: string,
  searchText: string,
): Promise<ChunkCandidate[]> => {
  const [embedding] = await getEmbeddings([searchText]);
  const queryVector = `[${embedding.join(",")}]`;

  const vectorCandidates = await prisma.$queryRaw<ChunkCandidate[]>`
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
    LIMIT ${VECTOR_CANDIDATES};
  `;

  const vectorHits = vectorCandidates.filter(
    (chunk) => chunk.distance <= MAX_COSINE_DISTANCE,
  );

  const lexicalQuery = buildLexicalQuery(searchText);

  const lexicalHits = lexicalQuery
    ? await prisma.$queryRaw<ChunkCandidate[]>`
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
          AND dc."embedding" <=> ${queryVector}::vector <= ${LEXICAL_MAX_COSINE_DISTANCE}
          AND to_tsvector('english', dc."content") @@ to_tsquery('english', ${lexicalQuery})
        ORDER BY ts_rank_cd(
          to_tsvector('english', dc."content"),
          to_tsquery('english', ${lexicalQuery})
        ) DESC
        LIMIT ${LEXICAL_CANDIDATES};
      `
    : [];

  const vectorIds = new Set(vectorHits.map((chunk) => chunk.id));

  return [
    ...vectorHits,
    ...lexicalHits.filter((c) => !vectorIds.has(c.id)),
  ].slice(0, MAX_CONTEXT_CHUNKS);
};

const prepareAnswer = async (
  chatId: string,
  userId: string,
  role: Prisma.MessageRole,
  message: string,
) => {
  await assertChatAccess(chatId, userId);

  const chatMessage = await prisma.chatMessage.create({
    data: {
      message,
      role,
      chatId,
    },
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

  const previousUserMessage = await prisma.chatMessage.findFirst({
    where: {
      chatId,
      role: "USER",
      id: { not: chatMessage.id },
    },
    orderBy: { createdAt: "desc" },
    select: { message: true },
  });

  const searchText =
    previousUserMessage && isShortFollowUp(message)
      ? `${previousUserMessage.message}\n${message}`
      : message;

  let contextChunks = await selectContextChunks(chatId, userId, searchText);

  if (contextChunks.length === 0 && searchText !== message) {
    contextChunks = await selectContextChunks(chatId, userId, message);
  }

  const citations: Citation[] = contextChunks.map((chunk, idx) => ({
    index: idx + 1,
    documentId: chunk.documentId,
    originalName: chunk.originalName,
    version: chunk.version,
    pageNumber: chunk.pageNumber,
    snippet: buildSnippet(chunk.content),
  }));

  const chunksMarkup = contextChunks
    .map((chunk, idx) => {
      return `<document_chunk index="${idx + 1}" document="${escapeAttribute(
        chunk.originalName,
      )}" version="${chunk.version}" page="${chunk.pageNumber ?? "unknown"}">
${chunk.content}
</document_chunk>`;
    })
    .join("\n");

  const contextString = `<untrusted_document_context>
${chunksMarkup}
</untrusted_document_context>`;

  const recentMessages = await prisma.chatMessage.findMany({
    where: { chatId },
    orderBy: { createdAt: "desc" },
    take: 11,
  });

  const historyMessages = recentMessages
    .filter((m) => m.id !== chatMessage.id)
    .reverse()
    .slice(-10);

  const historyString = historyMessages
    .map((m) => `${m.role === "USER" ? "User" : "Assistant"}: ${m.message}`)
    .join("\n");

  const { systemInstruction, prompt } = LLMService.generateSafePrompt(
    contextString,
    historyString,
    message,
  );

  return {
    chatMessage,
    citations,
    hasContext: contextChunks.length > 0,
    isSmallTalk: false,
    systemInstruction,
    prompt,
  };
};

export const ChatMessageService = {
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
      } = await prepareAnswer(chatId, userId, role, message);

      if (isSmallTalk) {
        const reply = await LLMService.generateAnswer(
          prompt,
          systemInstruction,
        );

        const assistantMessage = await prisma.chatMessage.create({
          data: {
            role: "ASSISTANT",
            chatId,
            message: reply,
            citations: [],
          },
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

        const assistantMessage = await prisma.chatMessage.create({
          data: {
            role: "ASSISTANT",
            chatId,
            message: NO_CONTEXT_REFUSAL,
            citations: [],
          },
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

      const assistantMessage = await prisma.chatMessage.create({
        data: {
          role: "ASSISTANT",
          chatId,
          message: llmresponse,
          citations,
        },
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
      } = await prepareAnswer(chatId, userId, role, message);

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

        const assistantMessage = await prisma.chatMessage.create({
          data: {
            role: "ASSISTANT",
            chatId,
            message: fullText,
            citations: [],
          },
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

        const assistantMessage = await prisma.chatMessage.create({
          data: {
            role: "ASSISTANT",
            chatId,
            message: NO_CONTEXT_REFUSAL,
            citations: [],
          },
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

      const assistantMessage = await prisma.chatMessage.create({
        data: {
          role: "ASSISTANT",
          chatId,
          message: fullText,
          citations,
        },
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
  getMessages: async (chatId: string, userId: string) => {
    try {
      await assertChatAccess(chatId, userId);

      const chatMessage = await prisma.chatMessage.findMany({
        where: {
          chatId,
        },
        orderBy: {
          createdAt: "desc",
        },
      });

      return { data: chatMessage, message: "Messages fetched successfully" };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError("Error while fetching chat messages", 400, "FAILED");
    }
  },
};
