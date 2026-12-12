import { NextFunction, Request, Response } from "express";
import { ChatRepository } from "../modules/chat/chat.repository";

export const requireChatAccess = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const userId = req.user?.id;

  if (!userId) {
    return res.status(401).json({
      status: 401,
      message: "Unauthorized Access",
    });
  }

  const { chatId } = req.params as { chatId: string };

  const chat = await ChatRepository.findChatById(chatId, userId);

  if (!chat) {
    return res.status(404).json({
      status: 404,
      error: { code: "NOT_FOUND", message: "Chat not found." },
      meta: null,
    });
  }

  next();
};
