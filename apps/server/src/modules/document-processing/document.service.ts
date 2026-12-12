import { User } from "better-auth";
import { randomUUID } from "crypto";
import { DocumentQueue } from "../../lib/bullmq/document-queue";
import { Prisma } from "@repo/db";
import { deleteFileFromS3, getPresignedUrl, uploadToS3 } from "@repo/utils";
import { AppError } from "../../middlewares/error.middleware";
import { DocumentRepository } from "./document.repository";

export const DocumentService = {
  uploadDocuments: async (
    files: Express.Multer.File[],
    user: User,
    chatId: string,
  ) => {
    const userId = user.id;

    const chat = await DocumentRepository.findChatForUser(chatId, userId);

    if (!chat) {
      throw new AppError("Chat not found.", 404, "NOT_FOUND");
    }

    const uploaded: {
      id: string;
      originalName: string;
      status: Prisma.DOCUMENT_STATUS;
      version: number;
    }[] = [];

    for (const file of files) {
      const documentId = randomUUID();
      const storageKey = `users/${userId}/${documentId}.pdf`;

      try {
        const latest = await DocumentRepository.findLatestVersion(
          userId,
          file.originalname,
        );
        const version = (latest?.version ?? 0) + 1;

        const document = await DocumentRepository.createDocument({
          id: documentId,
          userId,
          chatId,
          originalName: file.originalname,
          storageKey,
          mimeType: file.mimetype,
          size: file.size,
          version,
        });

        await uploadToS3({
          key: storageKey,
          body: file.buffer,
          contentType: file.mimetype,
        });

        await DocumentQueue.add("process-document", {
          documentId,
        });

        uploaded.push({
          id: documentId,
          originalName: file.originalname,
          status: document.status as Prisma.DOCUMENT_STATUS,
          version: document.version,
        });
      } catch (error) {
        console.log("error", error);
        await DocumentRepository.markFailed(documentId);

        throw new AppError("Document upload failed", 400, "FAILED");
      }
    }

    return { data: uploaded, message: "Documents uploaded successfully" };
  },
  getDocuments: async (chatId: string, userId: string) => {
    try {
      const documents = await DocumentRepository.findDocumentsInChat(
        chatId,
        userId,
      );

      return { data: documents, message: "Documents fetched successfully" };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError("Documents Fetch failed", 400, "FAILED");
    }
  },
  getAllDocuments: async (userId: string) => {
    try {
      const documents = await DocumentRepository.findDocumentsByUser(userId);

      return { data: documents, message: "Documents fetched successfully" };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError("Fetching documents failed", 400, "FAILED");
    }
  },
  attachDocument: async (
    chatId: string,
    documentId: string,
    userId: string,
  ) => {
    try {
      const [chat, document] = await DocumentRepository.findChatAndDocument(
        chatId,
        documentId,
        userId,
      );

      if (!chat) {
        throw new AppError("Chat not found.", 404, "NOT_FOUND");
      }

      if (!document) {
        throw new AppError("Document not found.", 404, "NOT_FOUND");
      }

      await DocumentRepository.attachDocument(chatId, documentId);

      return { data: document, message: "Document attached successfully" };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError("Attaching document failed", 400, "FAILED");
    }
  },
  getDocument: async (chatId: string, documentId: string, userId: string) => {
    try {
      const document = await DocumentRepository.findDocumentInChat(
        chatId,
        documentId,
        userId,
      );

      if (!document || !document.id) {
        throw new AppError("No document found.", 404, "NOT_FOUND");
      }

      return { data: document, message: "Document fetched successfully" };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError("Fetching Single Document failed", 400, "FAILED");
    }
  },
  detachDocument: async (
    chatId: string,
    documentId: string,
    userId: string,
  ) => {
    try {
      const [chat, document] = await DocumentRepository.findChatAndDocument(
        chatId,
        documentId,
        userId,
      );

      if (!chat) {
        throw new AppError("Chat not found.", 404, "NOT_FOUND");
      }

      if (!document) {
        throw new AppError("Document not found.", 404, "NOT_FOUND");
      }

      await DocumentRepository.detachDocument(chatId, documentId);

      return {
        data: { id: documentId },
        message: "Document detached successfully",
      };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError("Detaching document failed", 400, "FAILED");
    }
  },
  deleteDocument: async (
    chatId: string,
    documentId: string,
    userId: string,
  ) => {
    try {
      const document = await DocumentRepository.findDocumentInChat(
        chatId,
        documentId,
        userId,
      );

      if (!document) {
        throw new AppError("Document not found.", 404, "NOT_FOUND");
      }

      await deleteFileFromS3(document.storageKey);

      await DocumentRepository.deleteDocument(documentId);

      return {
        data: { id: documentId },
        message: "Document deleted successfully",
      };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError("Deleting Document failed", 400, "FAILED");
    }
  },
  downloadDocument: async (
    chatId: string,
    documentId: string,
    userId: string,
  ) => {
    try {
      const document = await DocumentRepository.findDocumentInChat(
        chatId,
        documentId,
        userId,
      );

      if (!document) {
        throw new AppError("Document not found.", 404, "NOT_FOUND");
      }

      const pdfUrl = getPresignedUrl(document.storageKey);
      return { data: { url: pdfUrl }, message: "Download link generated" };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError("Couldn't find Document url", 404, "FAILED");
    }
  },
};
