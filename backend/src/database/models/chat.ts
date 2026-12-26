import mongoose from "mongoose";

const { Schema } = mongoose;

const chatSessionSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  title: { type: String, maxlength: 160, default: "New conversation" },
  language: { type: String, enum: ["en", "ta"], default: "en" },
  spoilerFree: { type: Boolean, default: true },
  movieContextId: { type: String, default: null, maxlength: 9 },
  lastMessageAt: { type: Date, default: Date.now },
}, { timestamps: true, collection: "chat_sessions" });

chatSessionSchema.index({ userId: 1, lastMessageAt: -1 });

export const ChatSession = mongoose.models.ChatSession
  ?? mongoose.model("ChatSession", chatSessionSchema, "chat_sessions");

const chatMessageSchema = new Schema({
  sessionId: { type: Schema.Types.ObjectId, ref: "ChatSession", required: true },
  role: { type: String, enum: ["user", "assistant"], required: true },
  body: { type: String, required: true, maxlength: 20000 },
  sourceReferences: { type: [String], default: [] },
  containsSpoilers: { type: Boolean, default: false },
}, { timestamps: true, collection: "chat_messages" });

chatMessageSchema.index({ sessionId: 1, createdAt: 1 });

export const ChatMessage = mongoose.models.ChatMessage
  ?? mongoose.model("ChatMessage", chatMessageSchema, "chat_messages");
