import { Types } from "mongoose";
import { ChatMessage, ChatSession } from "../database/models/index.ts";
import type {
  ChatMessageRecord,
  ChatRepository,
  ChatSessionRecord,
} from "./repository.ts";

function sessionRecord(session: any): ChatSessionRecord {
  return {
    id: String(session._id),
    title: session.title,
    language: session.language,
    spoilerFree: session.spoilerFree,
    movieContextId: session.movieContextId ? String(session.movieContextId) : null,
    lastMessageAt: session.lastMessageAt.toISOString(),
  };
}

function messageRecord(message: any): ChatMessageRecord {
  return {
    id: String(message._id),
    role: message.role,
    body: message.body,
    sourceReferences: message.sourceReferences ?? [],
    containsSpoilers: message.containsSpoilers,
    createdAt: message.createdAt.toISOString(),
  };
}

export class MongoChatRepository implements ChatRepository {
  async createSession(input: {
    userId: string;
    title?: string;
    language: "en" | "ta";
    spoilerFree: boolean;
    movieContextId?: string;
  }): Promise<ChatSessionRecord> {
    const session = await ChatSession.create({
      userId: new Types.ObjectId(input.userId),
      title: input.title ?? "New conversation",
      language: input.language,
      spoilerFree: input.spoilerFree,
      movieContextId: input.movieContextId ?? null,
      lastMessageAt: new Date(),
    });
    return sessionRecord(session);
  }

  async listSessions(userId: string): Promise<ChatSessionRecord[]> {
    const sessions = await ChatSession.find({ userId: new Types.ObjectId(userId) })
      .sort({ lastMessageAt: -1 })
      .limit(50);
    return sessions.map(sessionRecord);
  }

  async getSession(userId: string, sessionId: string): Promise<ChatSessionRecord | null> {
    if (!Types.ObjectId.isValid(sessionId)) return null;
    const session = await ChatSession.findOne({
      _id: new Types.ObjectId(sessionId),
      userId: new Types.ObjectId(userId),
    });
    return session ? sessionRecord(session) : null;
  }

  async updateSession(
    userId: string,
    sessionId: string,
    input: Partial<Pick<ChatSessionRecord, "title" | "language" | "spoilerFree" | "movieContextId">>,
  ): Promise<ChatSessionRecord | null> {
    if (!Types.ObjectId.isValid(sessionId)) return null;
    const session = await ChatSession.findOneAndUpdate(
      { _id: new Types.ObjectId(sessionId), userId: new Types.ObjectId(userId) },
      { $set: { ...input, lastMessageAt: new Date() } },
      { new: true, runValidators: true },
    );
    return session ? sessionRecord(session) : null;
  }

  async deleteSession(userId: string, sessionId: string): Promise<boolean> {
    if (!Types.ObjectId.isValid(sessionId)) return false;
    const session = await ChatSession.findOneAndDelete({
      _id: new Types.ObjectId(sessionId),
      userId: new Types.ObjectId(userId),
    });
    if (!session) return false;
    await ChatMessage.deleteMany({ sessionId: session._id });
    return true;
  }

  async listMessages(userId: string, sessionId: string): Promise<ChatMessageRecord[]> {
    if (!Types.ObjectId.isValid(sessionId)) return [];
    const session = await ChatSession.findOne({
      _id: new Types.ObjectId(sessionId),
      userId: new Types.ObjectId(userId),
    }).select("_id");
    if (!session) return [];
    const messages = await ChatMessage.find({ sessionId: session._id }).sort({ createdAt: 1 }).limit(200);
    return messages.map(messageRecord);
  }

  async appendMessage(input: {
    userId: string;
    sessionId: string;
    role: "user" | "assistant";
    body: string;
    sourceReferences?: string[];
    containsSpoilers?: boolean;
  }): Promise<ChatMessageRecord> {
    if (!Types.ObjectId.isValid(input.sessionId)) throw new Error("Chat session not found.");
    const session = await ChatSession.findOne({
      _id: new Types.ObjectId(input.sessionId),
      userId: new Types.ObjectId(input.userId),
    });
    if (!session) throw new Error("Chat session not found.");
    const message = await ChatMessage.create({
      sessionId: session._id,
      role: input.role,
      body: input.body,
      sourceReferences: input.sourceReferences ?? [],
      containsSpoilers: input.containsSpoilers ?? false,
    });
    session.lastMessageAt = new Date();
    await session.save();
    return messageRecord(message);
  }
}
