import { Router } from "express";
import { documentsUpload } from "../../lib/multer";
import { authMiddleware } from "../../middlewares/auth.middleware";
import { requireChatAccess } from "../../middlewares/chat-access.middleware";
import { DocumentController } from "./document.controller";

export const DocumentRouter = Router() as Router;

DocumentRouter.post(
  "/chats/:chatId/documents",
  authMiddleware,
  requireChatAccess,
  documentsUpload.array("files"),
  DocumentController.uploadDocuments,
);

DocumentRouter.get(
  "/chats/:chatId/documents",
  authMiddleware,
  requireChatAccess,
  DocumentController.getDocuments,
);
DocumentRouter.post(
  "/chats/:chatId/documents/attach",
  authMiddleware,
  requireChatAccess,
  DocumentController.attachDocument,
);
DocumentRouter.get(
  "/documents",
  authMiddleware,
  DocumentController.getAllDocuments,
);
DocumentRouter.get(
  "/chats/:chatId/documents/:documentId",
  authMiddleware,
  requireChatAccess,
  DocumentController.getDocument,
);
DocumentRouter.delete(
  "/chats/:chatId/documents/:documentId",
  authMiddleware,
  requireChatAccess,
  DocumentController.deleteDocument,
);
DocumentRouter.delete(
  "/chats/:chatId/documents/:documentId/detach",
  authMiddleware,
  requireChatAccess,
  DocumentController.detachDocument,
);
DocumentRouter.post(
  "/chats/:chatId/documents/:documentId/download",
  authMiddleware,
  requireChatAccess,
  DocumentController.downloadDocument,
);
