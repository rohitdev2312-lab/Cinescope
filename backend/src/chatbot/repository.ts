export type ChatSessionRecord = {
  id: string;
  title: string;
  language: "en" | "ta";
  spoilerFree: boolean;
  movieContextId: string | null;
  lastMessageAt: string;
};

export type ChatMessageRecord = {
  id: string;
  role: "user" | "assistant";
  body: string;
  sourceReferences: string[];
  containsSpoilers: boolean;
  createdAt: string;
};

export type ChatRepository = {
  createSession(input: {
    userId: string;
    title?: string;
    language: "en" | "ta";
    spoilerFree: boolean;
    movieContextId?: string;
  }): Promise<ChatSessionRecord>;
  listSessions(userId: string): Promise<ChatSessionRecord[]>;
  getSession(userId: string, sessionId: string): Promise<ChatSessionRecord | null>;
  updateSession(
    userId: string,
    sessionId: string,
    input: Partial<Pick<ChatSessionRecord, "title" | "language" | "spoilerFree" | "movieContextId">>,
  ): Promise<ChatSessionRecord | null>;
  deleteSession(userId: string, sessionId: string): Promise<boolean>;
  listMessages(userId: string, sessionId: string): Promise<ChatMessageRecord[]>;
  appendMessage(input: {
    userId: string;
    sessionId: string;
    role: "user" | "assistant";
    body: string;
    sourceReferences?: string[];
    containsSpoilers?: boolean;
  }): Promise<ChatMessageRecord>;
};
