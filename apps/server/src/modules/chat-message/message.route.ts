import { Router } from "express";
import { ChatMessageController } from "./message.controller";
import { authMiddleware } from "../../middlewares/auth.middleware";
import { requireChatAccess } from "../../middlewares/chat-access.middleware";

export const ChatMessageRouter: Router = Router();

ChatMessageRouter.get(
  "/chats/:chatId/messages",
  authMiddleware,
  requireChatAccess,
  ChatMessageController.getMessages,
);
ChatMessageRouter.post(
  "/chats/:chatId/messages/stream",
  authMiddleware,
  requireChatAccess,
  ChatMessageController.streamMessage,
);
ChatMessageRouter.post(
  "/chats/:chatId/messages",
  authMiddleware,
  requireChatAccess,
  ChatMessageController.sendMessage,
);
