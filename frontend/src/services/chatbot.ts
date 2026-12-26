const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? "/api").replace(/\/$/, "");

export type ChatSession = {
  id: string;
  title: string;
  language: "en" | "ta";
  spoilerFree: boolean;
  movieContextId: string | null;
  lastMessageAt: string;
};

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  body: string;
  sourceReferences: string[];
  containsSpoilers: boolean;
  createdAt: string;
};

async function requestJson<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    ...options,
    credentials: "include",
    headers: { "Content-Type": "application/json", Accept: "application/json", ...options.headers },
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({})) as { error?: { message?: string } };
    throw new Error(payload.error?.message ?? "CineBot could not complete the request.");
  }
  return response.json() as Promise<T>;
}

export const chatbotApi = {
  listSessions: () => requestJson<{ results: ChatSession[] }>("/chat/sessions"),
  createSession: (input: Partial<Pick<ChatSession, "title" | "language" | "spoilerFree" | "movieContextId">>) =>
    requestJson<{ session: ChatSession }>("/chat/sessions", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  getSession: (id: string) =>
    requestJson<{ session: ChatSession; messages: ChatMessage[] }>(`/chat/sessions/${id}`),
  updateSession: (id: string, input: Partial<Pick<ChatSession, "title" | "language" | "spoilerFree" | "movieContextId">>) =>
    requestJson<{ session: ChatSession }>(`/chat/sessions/${id}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
  deleteSession: (id: string) =>
    requestJson<{ removed: boolean }>(`/chat/sessions/${id}`, { method: "DELETE" }),
  sendMessage: (id: string, message: string) =>
    requestJson<{ reply: ChatMessage; history: ChatMessage[] }>(`/chat/sessions/${id}/message`, {
      method: "POST",
      body: JSON.stringify({ message }),
    }),
};
