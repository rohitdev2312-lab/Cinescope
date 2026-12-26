import { Router, type RequestHandler, type Response } from "express";
import { z } from "zod";
import { mongoAuthRepository } from "../auth/mongoRepository.ts";
import { createOptionalAuth, createRequireAuth } from "../auth/router.ts";
import type { AuthRepository, PublicUser } from "../auth/repository.ts";
import { DatabaseUnavailableError, getDatabaseStatus } from "../database/connection.ts";
import { MongoUpcomingRepository } from "./mongoRepository.ts";
import type { UpcomingRepository } from "./repository.ts";

const pageSchema = z.coerce.number().int().min(1).max(500).default(1);
const tmdbMovieIdSchema = z.coerce.number().int().min(1).max(999_999_999);
const upcomingQuerySchema = z.object({
  page: pageSchema,
  region: z.string().regex(/^[A-Z]{2}$/).optional(),
  original_language: z.string().regex(/^[a-z]{2}$/).optional(),
});
const expectationSchema = z.object({
  expectedRating: z.number().min(1).max(10),
  excitementScore: z.number().int().min(1).max(5),
  prediction: z.enum(["hit", "average", "flop"]),
});
const reminderSchema = z.object({
  leadDays: z.union([z.literal(0), z.literal(1), z.literal(7), z.literal(30)]),
  region: z.string().regex(/^[A-Z]{2}$/).optional(),
});
const leaderboardQuerySchema = z.object({
  sort: z.enum(["anticipated", "expected-rating"]).default("anticipated"),
});

export type UpcomingRouterOptions = {
  repository?: UpcomingRepository;
  authRepository?: AuthRepository;
  jwtSecret?: string;
};

function userFrom(response: Response): PublicUser {
  const user = response.locals.authUser;
  if (!user) throw new Error("Authenticated user was missing after authorization.");
  return user;
}

function withDatabase(repositoryIsInjected: boolean, handler: RequestHandler): RequestHandler {
  return (request, response, next) => {
    if (!repositoryIsInjected && getDatabaseStatus() !== "connected") {
      next(new DatabaseUnavailableError());
      return;
    }
    return handler(request, response, next);
  };
}

export function createUpcomingRouter(options: UpcomingRouterOptions = {}): Router {
  const router = Router();
  const repository = options.repository ?? new MongoUpcomingRepository();
  const authRepository = options.authRepository ?? mongoAuthRepository;
  const requireAuth = createRequireAuth(authRepository, options.jwtSecret ?? process.env.JWT_SECRET);
  const optionalAuth = createOptionalAuth(authRepository, options.jwtSecret ?? process.env.JWT_SECRET);
  const database = (handler: RequestHandler) => withDatabase(Boolean(options.repository), handler);

  router.get("/upcoming/recently-added", database(async (request, response) => {
    const query = upcomingQuerySchema.parse(request.query);
    response.json(await repository.listRecentlyAdded({
      page: query.page,
      region: query.region,
      originalLanguage: query.original_language,
    }));
  }));

  router.get("/expectations/leaderboard", database(async (request, response) => {
    const query = leaderboardQuerySchema.parse(request.query);
    response.json({ results: await repository.listExpectationLeaderboard(query.sort) });
  }));

  router.get("/movies/:movieId/expectations", optionalAuth, database(async (request, response) => {
    const movieId = tmdbMovieIdSchema.parse(request.params.movieId);
    response.json(await repository.getExpectationSummary(
      movieId,
      response.locals.authUser?.id,
    ));
  }));

  router.put("/movies/:movieId/expectations", requireAuth, database(async (request, response) => {
    const movieId = tmdbMovieIdSchema.parse(request.params.movieId);
    const input = expectationSchema.parse(request.body);
    response.json(await repository.setExpectation(userFrom(response).id, movieId, input));
  }));

  router.delete("/movies/:movieId/expectations", requireAuth, database(async (request, response) => {
    const movieId = tmdbMovieIdSchema.parse(request.params.movieId);
    response.json({ removed: await repository.removeExpectation(userFrom(response).id, movieId) });
  }));

  router.get("/users/me/expectations", requireAuth, database(async (_request, response) => {
    response.json({ results: await repository.listMyExpectations(userFrom(response).id) });
  }));

  router.get("/users/me/reminders", requireAuth, database(async (_request, response) => {
    response.json({ results: await repository.listMyReminders(userFrom(response).id) });
  }));

  router.put("/movies/:movieId/reminder", requireAuth, database(async (request, response) => {
    const movieId = tmdbMovieIdSchema.parse(request.params.movieId);
    const { leadDays, region } = reminderSchema.parse(request.body);
    response.json({ reminder: await repository.setReminder(userFrom(response).id, movieId, leadDays, region) });
  }));

  router.delete("/movies/:movieId/reminder", requireAuth, database(async (request, response) => {
    const movieId = tmdbMovieIdSchema.parse(request.params.movieId);
    response.json({ removed: await repository.removeReminder(userFrom(response).id, movieId) });
  }));

  return router;
}
