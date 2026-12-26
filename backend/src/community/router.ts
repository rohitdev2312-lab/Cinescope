import { Router, type RequestHandler, type Response } from "express";
import { Types } from "mongoose";
import { z } from "zod";
import { mongoAuthRepository } from "../auth/mongoRepository.ts";
import { createOptionalAuth, createRequireAuth } from "../auth/router.ts";
import type { AuthRepository, PublicUser } from "../auth/repository.ts";
import { DatabaseUnavailableError, getDatabaseStatus } from "../database/connection.ts";
import {
  Comment,
  CommunityPost,
  CommunityPostLike,
  Follow,
  Notification,
  Poll,
  PollVote,
  Report,
  User,
  Movie,
  Review,
} from "../database/models/index.ts";

const postSchema = z.object({
  body: z.string().trim().min(1).max(10000),
  movieId: z.number().int().min(1).optional(),
  spoiler: z.boolean().default(false),
});
const commentSchema = z.object({
  body: z.string().trim().min(1).max(5000),
  spoiler: z.boolean().default(false),
  parentCommentId: z.string().optional(),
});
const reportSchema = z.object({
  targetType: z.enum(["review", "comment", "post", "user"]),
  targetId: z.string().min(1),
  reason: z.enum(["spam", "abuse", "spoiler", "misinformation", "other"]),
  details: z.string().max(1000).default(""),
});
const pollSchema = z.object({
  question: z.string().trim().min(1).max(300),
  options: z.array(z.string().trim().min(1).max(160)).min(2).max(10),
  endsAt: z.string().datetime().optional(),
});
const moderationSchema = z.object({
  status: z.enum(["hidden", "removed", "published"]),
});

export type CommunityRouterOptions = {
  authRepository?: AuthRepository;
  jwtSecret?: string;
};

function userFrom(response: Response): PublicUser {
  const user = response.locals.authUser;
  if (!user) throw new Error("Authenticated user was missing after authorization.");
  return user;
}

function routeParam(value: string | string[]): string {
  return typeof value === "string" ? value : value[0] ?? "";
}

async function movieObjectId(tmdbId: number): Promise<Types.ObjectId | null> {
  const movie = await Movie.findOne({ tmdbId }).select("_id");
  return movie?._id ?? null;
}

async function postRecord(post: any, currentUserId?: string) {
  const user = await User.findById(post.userId).select("username");
  let liked = false;
  if (currentUserId) {
    liked = Boolean(await CommunityPostLike.exists({ postId: post._id, userId: new Types.ObjectId(currentUserId) }));
  }
  return {
    id: String(post._id),
    userId: String(post.userId),
    username: user?.username ?? "CineScope member",
    body: post.body,
    spoiler: post.spoiler,
    postType: post.postType,
    status: post.status,
    likesCount: post.likesCount,
    commentsCount: post.commentsCount,
    likedByMe: liked,
    isOwner: Boolean(currentUserId && String(post.userId) === currentUserId),
    createdAt: post.createdAt.toISOString(),
  };
}

export function createCommunityRouter(options: CommunityRouterOptions = {}): Router {
  const router = Router();
  const authRepository = options.authRepository ?? mongoAuthRepository;
  const requireAuth = createRequireAuth(authRepository, options.jwtSecret ?? process.env.JWT_SECRET);
  const optionalAuth = createOptionalAuth(authRepository, options.jwtSecret ?? process.env.JWT_SECRET);
  const database = (handler: RequestHandler): RequestHandler => (request, response, next) => {
    if (getDatabaseStatus() !== "connected") {
      next(new DatabaseUnavailableError());
      return;
    }
    return handler(request, response, next);
  };

  router.get("/community/posts", optionalAuth, database(async (request, response) => {
    const page = z.coerce.number().int().min(1).max(500).default(1).parse(request.query.page);
    const pageSize = 20;
    const filter: any = { status: "published" };
    if (typeof request.query.spoiler === "string") filter.spoiler = request.query.spoiler === "true";
    const [posts, total] = await Promise.all([
      CommunityPost.find(filter).sort({ createdAt: -1 }).skip((page - 1) * pageSize).limit(pageSize),
      CommunityPost.countDocuments(filter),
    ]);
    response.json({
      page,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      totalResults: total,
      results: await Promise.all(posts.map((post) => postRecord(post, response.locals.authUser?.id))),
    });
  }));

  router.post("/community/posts", requireAuth, database(async (request, response) => {
    const input = postSchema.parse(request.body);
    const catalogMovieId = input.movieId ? await movieObjectId(input.movieId) : null;
    if (input.movieId && !catalogMovieId) {
      response.status(404).json({ error: { code: "MOVIE_NOT_FOUND", message: "This movie is not available in the CineScope catalog yet." } });
      return;
    }
    const post = await CommunityPost.create({
      userId: new Types.ObjectId(userFrom(response).id),
      body: input.body,
      movieId: catalogMovieId,
      spoiler: input.spoiler,
    });
    response.status(201).json({ post: await postRecord(post, userFrom(response).id) });
  }));

  router.put("/community/posts/:postId/like", requireAuth, database(async (request, response) => {
    const postIdParam = routeParam(request.params.postId);
    if (!Types.ObjectId.isValid(postIdParam)) {
      response.status(400).json({ error: { code: "INVALID_REQUEST", message: "Invalid post id." } });
      return;
    }
    const userId = new Types.ObjectId(userFrom(response).id);
    const postId = new Types.ObjectId(postIdParam);
    const post = await CommunityPost.findOne({ _id: postId, status: "published" });
    if (!post) {
      response.status(404).json({ error: { code: "POST_NOT_FOUND", message: "Community post not found." } });
      return;
    }
    const existing = await CommunityPostLike.findOne({ postId, userId });
    if (!existing) {
      await CommunityPostLike.create({ postId, userId });
      await CommunityPost.updateOne({ _id: postId }, { $inc: { likesCount: 1 } });
    }
    const count = await CommunityPostLike.countDocuments({ postId });
    response.json({ liked: true, count });
  }));

  router.delete("/community/posts/:postId/like", requireAuth, database(async (request, response) => {
    const postIdParam = routeParam(request.params.postId);
    if (!Types.ObjectId.isValid(postIdParam)) {
      response.status(400).json({ error: { code: "INVALID_REQUEST", message: "Invalid post id." } });
      return;
    }
    const postId = new Types.ObjectId(postIdParam);
    const userId = new Types.ObjectId(userFrom(response).id);
    const removed = await CommunityPostLike.findOneAndDelete({ postId, userId });
    if (removed) await CommunityPost.updateOne({ _id: postId }, { $inc: { likesCount: -1 } });
    const post = await CommunityPost.findById(postId);
    const count = await CommunityPostLike.countDocuments({ postId });
    response.json({ liked: false, count: Math.max(0, count) });
  }));

  router.get("/community/posts/:postId/comments", database(async (request, response) => {
    const postIdParam = routeParam(request.params.postId);
    if (!Types.ObjectId.isValid(postIdParam)) {
      response.status(400).json({ error: { code: "INVALID_REQUEST", message: "Invalid post id." } });
      return;
    }
    const comments = await Comment.find({
      targetType: "post",
      targetId: new Types.ObjectId(postIdParam),
      status: "published",
    }).sort({ createdAt: 1 });
    const results = await Promise.all(comments.map(async (comment) => {
      const user = await User.findById(comment.userId).select("username");
      return {
        id: String(comment._id),
        userId: String(comment.userId),
        username: user?.username ?? "CineScope member",
        body: comment.body,
        spoiler: comment.spoiler,
        createdAt: comment.createdAt.toISOString(),
      };
    }));
    response.json({ results });
  }));

  router.post("/community/posts/:postId/comments", requireAuth, database(async (request, response) => {
    const postIdParam = routeParam(request.params.postId);
    if (!Types.ObjectId.isValid(postIdParam)) {
      response.status(400).json({ error: { code: "INVALID_REQUEST", message: "Invalid post id." } });
      return;
    }
    const input = commentSchema.parse(request.body);
    const post = await CommunityPost.findOne({ _id: postIdParam, status: "published" });
    if (!post) {
      response.status(404).json({ error: { code: "POST_NOT_FOUND", message: "Community post not found." } });
      return;
    }
    const comment = await Comment.create({
      userId: new Types.ObjectId(userFrom(response).id),
      targetType: "post",
      targetId: post._id,
      parentCommentId: input.parentCommentId && Types.ObjectId.isValid(input.parentCommentId)
        ? new Types.ObjectId(input.parentCommentId)
        : null,
      body: input.body,
      spoiler: input.spoiler,
    });
    await CommunityPost.updateOne({ _id: post._id }, { $inc: { commentsCount: 1 } });
    response.status(201).json({ comment: {
      id: String(comment._id),
      userId: String(comment.userId),
      username: userFrom(response).username,
      body: comment.body,
      spoiler: comment.spoiler,
      createdAt: comment.createdAt.toISOString(),
    } });
  }));

  router.put("/users/:userId/follow", requireAuth, database(async (request, response) => {
    const userIdParam = routeParam(request.params.userId);
    if (!Types.ObjectId.isValid(userIdParam)) {
      response.status(400).json({ error: { code: "INVALID_REQUEST", message: "Invalid user id." } });
      return;
    }
    const followerId = new Types.ObjectId(userFrom(response).id);
    const followingId = new Types.ObjectId(userIdParam);
    if (followerId.equals(followingId)) {
      response.status(400).json({ error: { code: "INVALID_REQUEST", message: "Users cannot follow themselves." } });
      return;
    }
    await Follow.updateOne({ followerId, followingId }, { $setOnInsert: { followerId, followingId } }, { upsert: true });
    response.json({ following: true });
  }));

  router.delete("/users/:userId/follow", requireAuth, database(async (request, response) => {
    const userIdParam = routeParam(request.params.userId);
    if (!Types.ObjectId.isValid(userIdParam)) {
      response.status(400).json({ error: { code: "INVALID_REQUEST", message: "Invalid user id." } });
      return;
    }
    await Follow.findOneAndDelete({
      followerId: new Types.ObjectId(userFrom(response).id),
      followingId: new Types.ObjectId(userIdParam),
    });
    response.json({ following: false });
  }));

  router.get("/notifications", requireAuth, database(async (request, response) => {
    const notifications = await Notification.find({ userId: new Types.ObjectId(userFrom(response).id) })
      .sort({ createdAt: -1 }).limit(100);
    response.json({ results: notifications.map((item) => ({
      id: String(item._id),
      kind: item.kind,
      message: item.message,
      readAt: item.readAt?.toISOString() ?? null,
      createdAt: item.createdAt.toISOString(),
    })) });
  }));

  router.put("/notifications/read", requireAuth, database(async (request, response) => {
    await Notification.updateMany(
      { userId: new Types.ObjectId(userFrom(response).id), readAt: null },
      { $set: { readAt: new Date() } },
    );
    response.json({ markedRead: true });
  }));

  router.post("/reports", requireAuth, database(async (request, response) => {
    const input = reportSchema.parse(request.body);
    if (!Types.ObjectId.isValid(input.targetId)) {
      response.status(400).json({ error: { code: "INVALID_REQUEST", message: "Invalid report target id." } });
      return;
    }
    const report = await Report.create({
      reporterId: new Types.ObjectId(userFrom(response).id),
      targetType: input.targetType,
      targetId: new Types.ObjectId(input.targetId),
      reason: input.reason,
      details: input.details,
    });
    response.status(201).json({ report: { id: String(report._id), status: report.status } });
  }));

  router.post("/community/posts/:postId/poll", requireAuth, database(async (request, response) => {
    const input = pollSchema.parse(request.body);
    const postIdParam = routeParam(request.params.postId);
    if (!Types.ObjectId.isValid(postIdParam)) {
      response.status(400).json({ error: { code: "INVALID_REQUEST", message: "Invalid post id." } });
      return;
    }
    const post = await CommunityPost.findOne({ _id: postIdParam, status: "published" });
    if (!post) {
      response.status(404).json({ error: { code: "POST_NOT_FOUND", message: "Community post not found." } });
      return;
    }
    if (String(post.userId) !== userFrom(response).id) {
      response.status(403).json({ error: { code: "FORBIDDEN", message: "Only the post owner can add a poll." } });
      return;
    }
    await CommunityPost.updateOne({ _id: post._id }, { $set: { postType: "poll" } });
    const poll = await Poll.create({
      postId: post._id,
      question: input.question,
      options: input.options.map((label) => ({ label })),
      endsAt: input.endsAt ? new Date(input.endsAt) : null,
    });
    response.status(201).json({ poll: { id: String(poll._id), question: poll.question, options: poll.options } });
  }));

  router.put("/polls/:pollId/vote", requireAuth, database(async (request, response) => {
    const pollIdParam = routeParam(request.params.pollId);
    if (!Types.ObjectId.isValid(pollIdParam)) {
      response.status(400).json({ error: { code: "INVALID_REQUEST", message: "Invalid poll id." } });
      return;
    }
    const input = z.object({ optionId: z.string().min(1) }).parse(request.body);
    const poll = await Poll.findById(pollIdParam);
    if (!poll || poll.status !== "open") {
      response.status(404).json({ error: { code: "POLL_NOT_FOUND", message: "Poll not found or closed." } });
      return;
    }
    const option = poll.options.find((item: any) => String(item._id) === input.optionId);
    if (!option) {
      response.status(400).json({ error: { code: "INVALID_REQUEST", message: "Invalid poll option." } });
      return;
    }
    await PollVote.findOneAndUpdate(
      { pollId: poll._id, userId: new Types.ObjectId(userFrom(response).id) },
      { $set: { optionId: option._id } },
      { upsert: true, new: true },
    );
    const counts = await Promise.all(poll.options.map(async (item: any) =>
      ({ optionId: String(item._id), label: item.label, count: await PollVote.countDocuments({ pollId: poll._id, optionId: item._id }) }),
    ));
    response.json({ results: counts });
  }));

  const requireAdmin: RequestHandler = (request, response, next) => {
    if (response.locals.authUser?.role !== "admin") {
      response.status(403).json({ error: { code: "FORBIDDEN", message: "Administrator access required." } });
      return;
    }
    next();
  };

  router.get("/admin/summary", requireAuth, requireAdmin, database(async (_request, response) => {
    const [users, posts, reviews, reports, openReports] = await Promise.all([
      User.countDocuments({}),
      CommunityPost.countDocuments({}),
      Review.countDocuments({}),
      Report.countDocuments({}),
      Report.countDocuments({ status: { $in: ["open", "reviewing"] } }),
    ]);
    response.json({ users, posts, reviews, reports, openReports });
  }));

  router.get("/admin/reports", requireAuth, requireAdmin, database(async (_request, response) => {
    const reports = await Report.find({ status: { $in: ["open", "reviewing"] } }).sort({ createdAt: 1 }).limit(100);
    response.json({ results: reports.map((item) => ({
      id: String(item._id),
      targetType: item.targetType,
      targetId: String(item.targetId),
      reason: item.reason,
      details: item.details,
      status: item.status,
      createdAt: item.createdAt.toISOString(),
    })) });
  }));

  router.patch("/admin/reports/:reportId", requireAuth, requireAdmin, database(async (request, response) => {
    const input = z.object({ status: z.enum(["reviewing", "resolved", "dismissed"]) }).parse(request.body);
    const reportIdParam = routeParam(request.params.reportId);
    if (!Types.ObjectId.isValid(reportIdParam)) {
      response.status(400).json({ error: { code: "INVALID_REQUEST", message: "Invalid report id." } });
      return;
    }
    const report = await Report.findByIdAndUpdate(
      reportIdParam,
      {
        $set: {
          status: input.status,
          resolvedBy: input.status === "resolved" || input.status === "dismissed" ? new Types.ObjectId(userFrom(response).id) : null,
          resolvedAt: input.status === "resolved" || input.status === "dismissed" ? new Date() : null,
        },
      },
      { new: true },
    );
    if (!report) {
      response.status(404).json({ error: { code: "REPORT_NOT_FOUND", message: "Report not found." } });
      return;
    }
    response.json({ report: { id: String(report._id), status: report.status } });
  }));

  router.patch("/admin/posts/:postId", requireAuth, requireAdmin, database(async (request, response) => {
    const input = moderationSchema.parse(request.body);
    const postIdParam = routeParam(request.params.postId);
    if (!Types.ObjectId.isValid(postIdParam)) {
      response.status(400).json({ error: { code: "INVALID_REQUEST", message: "Invalid post id." } });
      return;
    }
    const post = await CommunityPost.findByIdAndUpdate(postIdParam, { $set: { status: input.status } }, { new: true });
    if (!post) {
      response.status(404).json({ error: { code: "POST_NOT_FOUND", message: "Community post not found." } });
      return;
    }
    response.json({ post: await postRecord(post, userFrom(response).id) });
  }));

  return router;
}
