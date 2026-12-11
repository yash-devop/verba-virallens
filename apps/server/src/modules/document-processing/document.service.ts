import { User } from "better-auth";
import { randomUUID } from "crypto";
import { DocumentQueue } from "../../lib/bullmq/document-queue";
import { prisma, Prisma } from "@repo/db";
import { deleteFileFromS3, getPresignedUrl, uploadToS3 } from "@repo/utils";
import { AppError } from "../../middlewares/error.middleware";

export const DocumentService = {
  uploadDocuments: async (
    files: Express.Multer.File[],
    user: User,
    chatId: string,
  ) => {
    const userId = user.id;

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

    const res: {
      id: string;
      originalName: string;
      status: Prisma.DOCUMENT_STATUS;
      version: number;
    }[] = [];

    for (const file of files) {
      const documentId = randomUUID();
      const storageKey = `users/${userId}/${documentId}.pdf`;

      try {
        const latest = await prisma.document.findFirst({
          where: {
            userId,
            originalName: file.originalname,
          },
          orderBy: {
            version: "desc",
          },
          select: {
            version: true,
          },
        });

        const version = (latest?.version ?? 0) + 1;

        const document = await prisma.document.create({
          data: {
            id: documentId,
            userId,
            originalName: file.originalname,
            storageKey,
            mimeType: file.mimetype,
            size: file.size,
            version,
            isLatest: false,
            chats: {
              create: {
                chatId,
              },
            },
          },
        });

        await uploadToS3({
          key: storageKey,
          body: file.buffer,
          contentType: file.mimetype,
        });

        await DocumentQueue.add("process-document", {
          documentId,
        });

        res.push({
          id: documentId,
          originalName: file.originalname,
          status: document.status as Prisma.DOCUMENT_STATUS,
          version: document.version,
        });
      } catch (error) {
        console.log("error", error);
        await prisma.document.updateMany({
          where: {
            id: documentId,
          },
          data: {
            status: "FAILED",
          },
        });

        throw new AppError("Document upload failed", 400, "FAILED");
      }
    }

    return { data: res, message: "Documents uploaded successfully" };
  },
  getDocuments: async (chatId: string, userId: string) => {
    try {
      const documents = await prisma.document.findMany({
        where: {
          userId,
          chats: {
            some: {
              chatId,
            },
          },
        },
      });

      return { data: documents, message: "Documents fetched successfully" };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError("Documents Fetch failed", 400, "FAILED");
    }
  },
  getAllDocuments: async (userId: string) => {
    try {
      const documents = await prisma.document.findMany({
        where: {
          userId,
        },
        orderBy: {
          createdAt: "desc",
        },
      });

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
      const [chat, document] = await Promise.all([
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
      ]);

      if (!chat) {
        throw new AppError("Chat not found.", 404, "NOT_FOUND");
      }

      if (!document) {
        throw new AppError("Document not found.", 404, "NOT_FOUND");
      }

      await prisma.chatDocument.upsert({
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
      });

      return { data: document, message: "Document attached successfully" };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError("Attaching document failed", 400, "FAILED");
    }
  },
  getDocument: async (chatId: string, documentId: string, userId: string) => {
    try {
      const document = await prisma.document.findUnique({
        where: {
          id: documentId,
          userId,
          chats: {
            some: {
              chatId,
            },
          },
        },
      });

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
      const [chat, document] = await Promise.all([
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
      ]);

      if (!chat) {
        throw new AppError("Chat not found.", 404, "NOT_FOUND");
      }

      if (!document) {
        throw new AppError("Document not found.", 404, "NOT_FOUND");
      }

      await prisma.chatDocument.delete({
        where: {
          chatId_documentId: {
            chatId,
            documentId,
          },
        },
      });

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
      const document = await prisma.document.findFirst({
        where: {
          id: documentId,
          userId,
          chats: {
            some: {
              chatId,
            },
          },
        },
      });

      if (!document) {
        throw new AppError("Document not found.", 404, "NOT_FOUND");
      }

      await deleteFileFromS3(document.storageKey);

      await prisma.document.delete({
        where: {
          id: documentId,
        },
      });

      return { data: { id: documentId }, message: "Document deleted successfully" };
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
      const document = await prisma.document.findFirst({
        where: {
          id: documentId,
          userId,
          chats: {
            some: {
              chatId,
            },
          },
        },
      });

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
