import { Router, type RequestHandler, type Response } from "express";
import { z } from "zod";
import { mongoAuthRepository } from "../auth/mongoRepository.ts";
import { createRequireAuth } from "../auth/router.ts";
import type { AuthRepository, PublicUser } from "../auth/repository.ts";
import { DatabaseUnavailableError, getDatabaseStatus } from "../database/connection.ts";
import type { MovieCatalog } from "../tmdb.ts";
import { MongoChatRepository } from "./mongoRepository.ts";
import type { ChatRepository } from "./repository.ts";

const sessionSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  language: z.enum(["en", "ta"]).default("en"),
  spoilerFree: z.boolean().default(true),
  movieContextId: z.string().regex(/^[1-9]\d{0,8}$/).optional(),
});
const messageSchema = z.object({
  message: z.string().trim().min(1).max(4000),
});

export type ChatbotRouterOptions = {
  repository?: ChatRepository;
  authRepository?: AuthRepository;
  jwtSecret?: string;
  catalog: MovieCatalog;
};

function userFrom(response: Response): PublicUser {
  const user = response.locals.authUser;
  if (!user) throw new Error("Authenticated user was missing after authorization.");
  return user;
}

export function createChatbotRouter(options: ChatbotRouterOptions): Router {
  const router = Router();
  const repository = options.repository ?? new MongoChatRepository();
  const authRepository = options.authRepository ?? mongoAuthRepository;
  const requireAuth = createRequireAuth(authRepository, options.jwtSecret ?? process.env.JWT_SECRET);
  const database = (handler: RequestHandler): RequestHandler => (request, response, next) => {
    if (!options.repository && getDatabaseStatus() !== "connected") {
      next(new DatabaseUnavailableError());
      return;
    }
    return handler(request, response, next);
  };

  router.use(requireAuth, database);

  router.get("/chat/sessions", async (request, response) => {
    response.json({ results: await repository.listSessions(userFrom(response).id) });
  });

  router.post("/chat/sessions", async (request, response) => {
    const input = sessionSchema.parse(request.body);
    const session = await repository.createSession({ userId: userFrom(response).id, ...input });
    response.status(201).json({ session });
  });

  router.get("/chat/sessions/:sessionId", async (request, response) => {
    const user = userFrom(response);
    const session = await repository.getSession(user.id, request.params.sessionId);
    if (!session) {
      response.status(404).json({ error: { code: "CHAT_SESSION_NOT_FOUND", message: "Chat session not found." } });
      return;
    }
    response.json({ session, messages: await repository.listMessages(user.id, session.id) });
  });

  router.patch("/chat/sessions/:sessionId", async (request, response) => {
    const input = sessionSchema.partial().parse(request.body);
    const session = await repository.updateSession(userFrom(response).id, request.params.sessionId, input);
    if (!session) {
      response.status(404).json({ error: { code: "CHAT_SESSION_NOT_FOUND", message: "Chat session not found." } });
      return;
    }
    response.json({ session });
  });

  router.delete("/chat/sessions/:sessionId", async (request, response) => {
    const removed = await repository.deleteSession(userFrom(response).id, request.params.sessionId);
    if (!removed) {
      response.status(404).json({ error: { code: "CHAT_SESSION_NOT_FOUND", message: "Chat session not found." } });
      return;
    }
    response.json({ removed: true });
  });

  router.post("/chat/sessions/:sessionId/message", async (request, response) => {
    const user = userFrom(response);
    const { message } = messageSchema.parse(request.body);
    const session = await repository.getSession(user.id, request.params.sessionId);
    if (!session) {
      response.status(404).json({ error: { code: "CHAT_SESSION_NOT_FOUND", message: "Chat session not found." } });
      return;
    }

    const userMessage = await repository.appendMessage({
      userId: user.id,
      sessionId: session.id,
      role: "user",
      body: message,
    });

    const history = await repository.listMessages(user.id, session.id);
    let context = "";
    const references: string[] = [];
    if (session.movieContextId) {
      try {
        const movie = await options.catalog.getMovieDetails(session.movieContextId);
        context = JSON.stringify({
          title: movie.title,
          originalTitle: movie.originalTitle,
          releaseDate: movie.releaseDate,
          overview: movie.overview,
          genres: movie.genres,
          director: movie.credits.director,
          tmdbVoteAverage: movie.tmdbVoteAverage,
        });
        references.push(`https://www.themoviedb.org/movie/${session.movieContextId}`);
      } catch {
        context = "The requested movie context could not be retrieved.";
      }
    }

    let reply: string;
    const llmUrl = process.env.LLM_API_URL;
    const llmKey = process.env.LLM_API_KEY;
    if (llmUrl && llmKey) {
      const prompt = [
        "You are CineBot for CineScope.",
        "Use only the supplied movie facts and conversation.",
        "Do not invent dates, ratings, plot details, cast, or streaming availability.",
        "When movie facts are absent, say that clearly.",
        session.spoilerFree ? "Avoid plot spoilers unless the user explicitly asks." : "Spoilers may be included only for the requested movie.",
        `Respond in ${session.language === "ta" ? "Tamil" : "English"}.`,
        `Grounding context: ${context || "none"}`,
        `User: ${message}`,
      ].join("\n");
      try {
        const llmResponse = await fetch(llmUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${llmKey}` },
          body: JSON.stringify({
            model: process.env.LLM_MODEL,
            temperature: 0.2,
            messages: [
              { role: "system", content: "Answer movie questions only from supplied CineScope context." },
              ...history.slice(-10).map((item) => ({ role: item.role, content: item.body })),
              { role: "user", content: prompt },
            ],
          }),
        });
        if (!llmResponse.ok) throw new Error(`LLM returned ${llmResponse.status}`);
        const payload = await llmResponse.json() as { choices?: Array<{ message?: { content?: string } }> };
        reply = payload.choices?.[0]?.message?.content?.trim()
          ?? "I could not generate a grounded response. Please try again.";
      } catch {
        reply = "CineBot is unable to reach the configured AI provider right now. Try again later.";
      }
    } else {
      reply = context
        ? `I have limited movie context available for this conversation. ${session.spoilerFree ? "I will keep the answer spoiler-free." : "Spoiler mode is enabled."} Ask me about the selected movie’s title, release date, genres, director, or overview, and I will only use verified catalog information.`
        : "CineBot is ready, but no movie is selected and no AI provider is configured. Select a movie or configure LLM_API_URL and LLM_API_KEY.";
    }

    const assistantMessage = await repository.appendMessage({
      userId: user.id,
      sessionId: session.id,
      role: "assistant",
      body: reply,
      sourceReferences: references,
      containsSpoilers: false,
    });
    response.json({ message: userMessage, reply: assistantMessage, history });
  });

  return router;
}
