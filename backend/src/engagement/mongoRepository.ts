import mongoose from "mongoose";
import {
  Comment,
  Movie,
  Rating,
  Review,
  ReviewHelpful,
  ReviewLike,
} from "../database/models/index.ts";
import type {
  EngagementRepository,
  RatingSummary,
  ReviewComment,
  ReviewPage,
  ReviewRecord,
  UserRatingRecord,
} from "./repository.ts";
import { MovieNotFoundError } from "./repository.ts";

const pageSize = 20;

function isDuplicateKey(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}

function mongoId(value: string): mongoose.Types.ObjectId {
  return new mongoose.Types.ObjectId(value);
}

export class MongoEngagementRepository implements EngagementRepository {
  private async findMovie(tmdbId: number) {
    const movie = await Movie.findOne({ tmdbId });
    if (!movie) throw new MovieNotFoundError();
    return movie;
  }

  private async getReviewRecord(reviewId: string, currentUserId: string): Promise<ReviewRecord | null> {
    const review = await Review.findById(reviewId)
      .populate("userId", "username")
      .populate("movieId", "tmdbId title posterUrl")
      .lean();
    if (!review) return null;
    const author = review.userId;
    const movie = review.movieId;
    const authorId = author?._id?.toString() ?? author?.toString() ?? "";
    const [likesCount, helpfulCount, commentsCount, liked, helpful] = await Promise.all([
      ReviewLike.countDocuments({ reviewId }),
      ReviewHelpful.countDocuments({ reviewId }),
      Comment.countDocuments({ targetType: "review", targetId: reviewId, status: "published" }),
      ReviewLike.exists({ reviewId, userId: currentUserId }),
      ReviewHelpful.exists({ reviewId, userId: currentUserId }),
    ]);
    return {
      id: review._id.toString(),
      movieId: movie?.tmdbId ?? 0,
      movieTitle: movie?.title ?? "Unknown movie",
      posterUrl: movie?.posterUrl ?? null,
      userId: authorId,
      username: author?.username ?? "CineScope member",
      body: review.body,
      spoiler: review.spoiler,
      likesCount,
      helpfulCount,
      commentsCount,
      likedByMe: Boolean(liked),
      helpfulByMe: Boolean(helpful),
      isOwner: authorId === currentUserId,
      createdAt: new Date(review.createdAt).toISOString(),
      updatedAt: new Date(review.updatedAt).toISOString(),
    };
  }

  async getRatingSummary(tmdbId: number, userId?: string): Promise<RatingSummary> {
    const movie = await this.findMovie(tmdbId);
    const [groups, ownRating] = await Promise.all([
      Rating.aggregate([
        { $match: { movieId: movie._id } },
        {
          $group: {
            _id: "$value",
            count: { $sum: 1 },
            verifiedCount: { $sum: { $cond: ["$verified", 1, 0] } },
          },
        },
      ]),
      userId ? Rating.findOne({ movieId: movie._id, userId }).select("value").lean() : null,
    ]);

    const distribution = Object.fromEntries(Array.from({ length: 10 }, (_, index) => [String(index + 1), 0]));
    let count = 0;
    let total = 0;
    let verifiedCount = 0;
    for (const group of groups) {
      distribution[String(group._id)] = group.count;
      count += group.count;
      total += group._id * group.count;
      verifiedCount += group.verifiedCount;
    }

    return {
      average: count === 0 ? null : Math.round((total / count) * 100) / 100,
      count,
      verifiedCount,
      distribution,
      myRating: ownRating?.value ?? null,
    };
  }

  async setRating(userId: string, tmdbId: number, value: number): Promise<RatingSummary> {
    const movie = await this.findMovie(tmdbId);
    try {
      await Rating.findOneAndUpdate(
        { movieId: movie._id, userId },
        { $set: { value } },
        { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
      );
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;
      await Rating.findOneAndUpdate(
        { movieId: movie._id, userId },
        { $set: { value } },
        { new: true, runValidators: true },
      );
    }
    return this.getRatingSummary(tmdbId, userId);
  }

  async removeRating(userId: string, tmdbId: number): Promise<boolean> {
    const movie = await this.findMovie(tmdbId);
    const result = await Rating.deleteOne({ movieId: movie._id, userId });
    return result.deletedCount > 0;
  }

  async listReviews(input: {
    movieId?: number;
    userId?: string;
    currentUserId?: string;
    sort: "latest" | "popular";
    page: number;
  }): Promise<ReviewPage> {
    const filter: Record<string, unknown> = { status: "published" };
    if (input.movieId !== undefined) {
      const movie = await this.findMovie(input.movieId);
      filter.movieId = movie._id;
    }
    if (input.userId) filter.userId = input.userId;
    const sort: Record<string, 1 | -1> = input.sort === "popular"
      ? { likesCount: -1 as const, helpfulCount: -1 as const, createdAt: -1 as const }
      : { createdAt: -1 as const };

    const [totalResults, reviews] = await Promise.all([
      Review.countDocuments(filter),
      Review.find(filter)
        .sort(sort)
        .skip((input.page - 1) * pageSize)
        .limit(pageSize)
        .populate("userId", "username")
        .populate("movieId", "tmdbId title posterUrl")
        .lean(),
    ]);
    const ids = reviews.map((review) => review._id);
    const [liked, helpful] = input.currentUserId && ids.length
      ? await Promise.all([
        ReviewLike.find({ userId: input.currentUserId, reviewId: { $in: ids } }).select("reviewId").lean(),
        ReviewHelpful.find({ userId: input.currentUserId, reviewId: { $in: ids } }).select("reviewId").lean(),
      ])
      : [[], []];
    const likedIds = new Set(liked.map((item) => item.reviewId.toString()));
    const helpfulIds = new Set(helpful.map((item) => item.reviewId.toString()));

    return {
      page: input.page,
      totalPages: Math.ceil(totalResults / pageSize),
      totalResults,
      results: reviews.map((review) => {
        const author = review.userId;
        const movie = review.movieId;
        const authorId = author?._id?.toString() ?? author?.toString() ?? "";
        return {
          id: review._id.toString(),
          movieId: movie?.tmdbId ?? 0,
          movieTitle: movie?.title ?? "Unknown movie",
          posterUrl: movie?.posterUrl ?? null,
          userId: authorId,
          username: author?.username ?? "CineScope member",
          body: review.body,
          spoiler: review.spoiler,
          likesCount: review.likesCount ?? 0,
          helpfulCount: review.helpfulCount ?? 0,
          commentsCount: review.commentsCount ?? 0,
          likedByMe: likedIds.has(review._id.toString()),
          helpfulByMe: helpfulIds.has(review._id.toString()),
          isOwner: input.currentUserId !== undefined && authorId === input.currentUserId,
          createdAt: new Date(review.createdAt).toISOString(),
          updatedAt: new Date(review.updatedAt).toISOString(),
        };
      }),
    };
  }

  async createReview(userId: string, tmdbId: number, body: string, spoiler: boolean): Promise<ReviewRecord> {
    const movie = await this.findMovie(tmdbId);
    const review = await Review.create({ userId, movieId: movie._id, body, spoiler });
    const saved = await this.getReviewRecord(review._id.toString(), userId);
    if (!saved) throw new Error("The new review could not be reloaded.");
    return saved;
  }

  async updateReview(
    userId: string,
    reviewId: string,
    body: string,
    spoiler: boolean,
  ): Promise<ReviewRecord | null> {
    const review = await Review.findOneAndUpdate(
      { _id: mongoId(reviewId), userId, status: "published" },
      { $set: { body, spoiler } },
      { new: true, runValidators: true },
    ).lean();
    if (!review) return null;
    return this.getReviewRecord(review._id.toString(), userId);
  }

  async deleteReview(userId: string, reviewId: string): Promise<boolean> {
    const review = await Review.findOneAndDelete({ _id: mongoId(reviewId), userId });
    if (!review) return false;
    await Promise.all([
      ReviewLike.deleteMany({ reviewId }),
      ReviewHelpful.deleteMany({ reviewId }),
      Comment.deleteMany({ targetType: "review", targetId: reviewId }),
    ]);
    return true;
  }

  async setReviewAction(
    userId: string,
    reviewId: string,
    action: "like" | "helpful",
    active: boolean,
  ): Promise<{ active: boolean; count: number } | null> {
    const review = await Review.findOne({ _id: mongoId(reviewId), status: "published" }).select("_id");
    if (!review) return null;
    const Reaction = action === "like" ? ReviewLike : ReviewHelpful;
    const field = action === "like" ? "likesCount" : "helpfulCount";
    if (active) {
      try {
        const result = await Reaction.updateOne(
          { userId, reviewId },
          { $setOnInsert: { userId, reviewId } },
          { upsert: true },
        );
        if (result.upsertedCount > 0) {
          await Review.updateOne({ _id: reviewId }, { $inc: { [field]: 1 } });
        }
      } catch (error) {
        if (!isDuplicateKey(error)) throw error;
      }
    } else {
      const result = await Reaction.deleteOne({ userId, reviewId });
      if (result.deletedCount > 0) {
        await Review.updateOne(
          { _id: reviewId, [field]: { $gt: 0 } },
          { $inc: { [field]: -1 } },
        );
      }
    }
    const updated = await Review.findById(reviewId).select(field).lean();
    return { active, count: updated?.[field] ?? 0 };
  }

  async listComments(reviewId: string, currentUserId?: string): Promise<ReviewComment[] | null> {
    const reviewExists = await Review.exists({ _id: mongoId(reviewId), status: "published" });
    if (!reviewExists) return null;
    const comments = await Comment.find({ targetType: "review", targetId: reviewId, status: "published" })
      .sort({ createdAt: 1 })
      .populate("userId", "username")
      .lean();
    return comments.map((comment) => {
      const author = comment.userId;
      const userId = author?._id?.toString() ?? author?.toString() ?? "";
      return {
        id: comment._id.toString(),
        userId,
        username: author?.username ?? "CineScope member",
        body: comment.body,
        spoiler: comment.spoiler,
        isOwner: currentUserId !== undefined && userId === currentUserId,
        createdAt: new Date(comment.createdAt).toISOString(),
      };
    });
  }

  async createComment(
    userId: string,
    reviewId: string,
    body: string,
    spoiler: boolean,
  ): Promise<ReviewComment | null> {
    const review = await Review.findOne({ _id: mongoId(reviewId), status: "published" }).select("_id");
    if (!review) return null;
    const comment = await Comment.create({
      userId,
      targetType: "review",
      targetId: review._id,
      body,
      spoiler,
    });
    await Review.updateOne({ _id: reviewId }, { $inc: { commentsCount: 1 } });
    const saved = await Comment.findById(comment._id).populate("userId", "username").lean();
    if (!saved) throw new Error("The new comment could not be reloaded.");
    const author = saved.userId;
    return {
      id: saved._id.toString(),
      userId: userId,
      username: author?.username ?? "CineScope member",
      body: saved.body,
      spoiler: saved.spoiler,
      isOwner: true,
      createdAt: new Date(saved.createdAt).toISOString(),
    };
  }

  async deleteComment(userId: string, reviewId: string, commentId: string): Promise<boolean> {
    const result = await Comment.deleteOne({
      _id: mongoId(commentId),
      targetId: mongoId(reviewId),
      targetType: "review",
      userId,
    });
    if (result.deletedCount > 0) {
      await Review.updateOne(
        { _id: reviewId, commentsCount: { $gt: 0 } },
        { $inc: { commentsCount: -1 } },
      );
    }
    return result.deletedCount > 0;
  }

  async listMyRatings(userId: string, page: number) {
    const filter = { userId };
    const [totalResults, ratings] = await Promise.all([
      Rating.countDocuments(filter),
      Rating.find(filter)
        .sort({ updatedAt: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .populate("movieId", "tmdbId title posterUrl")
        .lean(),
    ]);
    const results: UserRatingRecord[] = ratings.map((rating) => ({
      movieId: rating.movieId?.tmdbId ?? 0,
      movieTitle: rating.movieId?.title ?? "Unknown movie",
      posterUrl: rating.movieId?.posterUrl ?? null,
      value: rating.value,
      verified: rating.verified,
      updatedAt: new Date(rating.updatedAt).toISOString(),
    }));
    return { page, totalPages: Math.ceil(totalResults / pageSize), totalResults, results };
  }

  async listTopRated(page: number) {
    const [totalResults, groups] = await Promise.all([
      Rating.distinct("movieId").then((ids) => ids.length),
      Rating.aggregate([
        {
          $group: {
            _id: "$movieId",
            average: { $avg: "$value" },
            count: { $sum: 1 },
            verifiedCount: { $sum: { $cond: ["$verified", 1, 0] } },
          },
        },
        { $sort: { average: -1, count: -1, _id: 1 } },
        { $skip: (page - 1) * pageSize },
        { $limit: pageSize },
        {
          $lookup: {
            from: "movies",
            localField: "_id",
            foreignField: "_id",
            as: "movie",
          },
        },
        { $unwind: "$movie" },
        {
          $project: {
            _id: 0,
            movieId: "$movie.tmdbId",
            movieTitle: "$movie.title",
            posterUrl: "$movie.posterUrl",
            average: { $round: ["$average", 2] },
            count: 1,
            verifiedCount: 1,
          },
        },
      ]),
    ]);
    return {
      page,
      totalPages: Math.ceil(totalResults / pageSize),
      totalResults,
      results: groups,
    };
  }
}
