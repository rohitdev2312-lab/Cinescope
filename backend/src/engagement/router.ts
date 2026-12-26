import { Router, type Response, type RequestHandler } from "express";
import { z } from "zod";
import { mongoAuthRepository } from "../auth/mongoRepository.ts";
import { createOptionalAuth, createRequireAuth } from "../auth/router.ts";
import type { AuthRepository, PublicUser } from "../auth/repository.ts";
import { DatabaseUnavailableError, getDatabaseStatus } from "../database/connection.ts";
import { MongoEngagementRepository } from "./mongoRepository.ts";
import type { EngagementRepository } from "./repository.ts";

const pageSchema = z.coerce.number().int().min(1).max(500).default(1);
const tmdbMovieIdSchema = z.coerce.number().int().min(1).max(999_999_999);
const mongoIdSchema = z.string().regex(/^[a-f\d]{24}$/i);
const reviewSchema = z.object({
  body: z.string().trim().min(1).max(10_000),
  spoiler: z.boolean().default(false),
});
const commentSchema = z.object({
  body: z.string().trim().min(1).max(5_000),
  spoiler: z.boolean().default(false),
});
const ratingSchema = z.object({ value: z.number().int().min(1).max(10) });
const reviewListSchema = z.object({
  sort: z.enum(["latest", "popular"]).default("latest"),
  page: pageSchema,
});

export type EngagementRouterOptions = {
  repository?: EngagementRepository;
  authRepository?: AuthRepository;
  jwtSecret?: string;
};

function parse<T extends z.ZodType>(schema: T, value: unknown): z.infer<T> {
  return schema.parse(value);
}

function userFrom(response: Response): PublicUser {
  const user = response.locals.authUser;
  if (!user) throw new Error("Authenticated user was missing after authorization.");
  return user;
}

function withDatabase(
  repositoryIsInjected: boolean,
  handler: RequestHandler,
): RequestHandler {
  return (request, response, next) => {
    if (!repositoryIsInjected && getDatabaseStatus() !== "connected") {
      next(new DatabaseUnavailableError());
      return;
    }
    return handler(request, response, next);
  };
}

export function createEngagementRouter(options: EngagementRouterOptions = {}): Router {
  const router = Router();
  const repository = options.repository ?? new MongoEngagementRepository();
  const authRepository = options.authRepository ?? mongoAuthRepository;
  const jwtSecret = options.jwtSecret ?? process.env.JWT_SECRET;
  const requireAuth = createRequireAuth(authRepository, jwtSecret);
  const optionalAuth = createOptionalAuth(authRepository, jwtSecret);
  const database = (handler: RequestHandler) => withDatabase(Boolean(options.repository), handler);

  router.get("/ratings/top", optionalAuth, database(async (request, response) => {
    const { page } = parse(z.object({ page: pageSchema }), request.query);
    response.json(await repository.listTopRated(page));
  }));

  router.get("/movies/:movieId/ratings", optionalAuth, database(async (request, response) => {
    const movieId = tmdbMovieIdSchema.parse(request.params.movieId);
    const userId = response.locals.authUser?.id;
    response.json(await repository.getRatingSummary(movieId, userId));
  }));

  router.put("/movies/:movieId/ratings", requireAuth, database(async (request, response) => {
    const movieId = tmdbMovieIdSchema.parse(request.params.movieId);
    const { value } = parse(ratingSchema, request.body);
    response.json(await repository.setRating(userFrom(response).id, movieId, value));
  }));

  router.delete("/movies/:movieId/ratings", requireAuth, database(async (request, response) => {
    const movieId = tmdbMovieIdSchema.parse(request.params.movieId);
    const removed = await repository.removeRating(userFrom(response).id, movieId);
    response.json({
      removed,
      summary: await repository.getRatingSummary(movieId, userFrom(response).id),
    });
  }));

  router.get("/movies/:movieId/reviews", optionalAuth, database(async (request, response) => {
    const movieId = tmdbMovieIdSchema.parse(request.params.movieId);
    const { sort, page } = parse(reviewListSchema, request.query);
    response.json(await repository.listReviews({
      movieId,
      sort,
      page,
      currentUserId: response.locals.authUser?.id,
    }));
  }));

  router.post("/movies/:movieId/reviews", requireAuth, database(async (request, response) => {
    const movieId = tmdbMovieIdSchema.parse(request.params.movieId);
    const input = parse(reviewSchema, request.body);
    const review = await repository.createReview(userFrom(response).id, movieId, input.body, input.spoiler);
    response.status(201).json({ review });
  }));

  router.get("/reviews", optionalAuth, database(async (request, response) => {
    const { sort, page } = parse(reviewListSchema, request.query);
    response.json(await repository.listReviews({
      sort,
      page,
      currentUserId: response.locals.authUser?.id,
    }));
  }));

  router.patch("/reviews/:reviewId", requireAuth, database(async (request, response) => {
    const reviewId = mongoIdSchema.parse(request.params.reviewId);
    const input = parse(reviewSchema, request.body);
    const review = await repository.updateReview(userFrom(response).id, reviewId, input.body, input.spoiler);
    if (!review) {
      response.status(404).json({ error: { code: "REVIEW_NOT_FOUND", message: "That review no longer exists." } });
      return;
    }
    response.json({ review });
  }));

  router.delete("/reviews/:reviewId", requireAuth, database(async (request, response) => {
    const reviewId = mongoIdSchema.parse(request.params.reviewId);
    const removed = await repository.deleteReview(userFrom(response).id, reviewId);
    if (!removed) {
      response.status(404).json({ error: { code: "REVIEW_NOT_FOUND", message: "That review no longer exists." } });
      return;
    }
    response.status(204).end();
  }));

  for (const action of ["like", "helpful"] as const) {
    router.put(`/reviews/:reviewId/${action}`, requireAuth, database(async (request, response) => {
      const reviewId = mongoIdSchema.parse(request.params.reviewId);
      const result = await repository.setReviewAction(userFrom(response).id, reviewId, action, true);
      if (!result) {
        response.status(404).json({ error: { code: "REVIEW_NOT_FOUND", message: "That review no longer exists." } });
        return;
      }
      response.json(result);
    }));
    router.delete(`/reviews/:reviewId/${action}`, requireAuth, database(async (request, response) => {
      const reviewId = mongoIdSchema.parse(request.params.reviewId);
      const result = await repository.setReviewAction(userFrom(response).id, reviewId, action, false);
      if (!result) {
        response.status(404).json({ error: { code: "REVIEW_NOT_FOUND", message: "That review no longer exists." } });
        return;
      }
      response.json(result);
    }));
  }

  router.get("/reviews/:reviewId/comments", optionalAuth, database(async (request, response) => {
    const reviewId = mongoIdSchema.parse(request.params.reviewId);
    const comments = await repository.listComments(reviewId, response.locals.authUser?.id);
    if (!comments) {
      response.status(404).json({ error: { code: "REVIEW_NOT_FOUND", message: "That review no longer exists." } });
      return;
    }
    response.json({ results: comments });
  }));

  router.post("/reviews/:reviewId/comments", requireAuth, database(async (request, response) => {
    const reviewId = mongoIdSchema.parse(request.params.reviewId);
    const input = parse(commentSchema, request.body);
    const comment = await repository.createComment(userFrom(response).id, reviewId, input.body, input.spoiler);
    if (!comment) {
      response.status(404).json({ error: { code: "REVIEW_NOT_FOUND", message: "That review no longer exists." } });
      return;
    }
    response.status(201).json({ comment });
  }));

  router.delete("/reviews/:reviewId/comments/:commentId", requireAuth, database(async (request, response) => {
    const reviewId = mongoIdSchema.parse(request.params.reviewId);
    const commentId = mongoIdSchema.parse(request.params.commentId);
    const removed = await repository.deleteComment(userFrom(response).id, reviewId, commentId);
    if (!removed) {
      response.status(404).json({ error: { code: "COMMENT_NOT_FOUND", message: "That comment no longer exists." } });
      return;
    }
    response.status(204).end();
  }));

  router.get("/users/me/reviews", requireAuth, database(async (request, response) => {
    const { page } = parse(z.object({ page: pageSchema }), request.query);
    const user = userFrom(response);
    response.json(await repository.listReviews({
      userId: user.id,
      sort: "latest",
      page,
      currentUserId: user.id,
    }));
  }));

  router.get("/users/me/ratings", requireAuth, database(async (request, response) => {
    const { page } = parse(z.object({ page: pageSchema }), request.query);
    response.json(await repository.listMyRatings(userFrom(response).id, page));
  }));

  return router;
}
