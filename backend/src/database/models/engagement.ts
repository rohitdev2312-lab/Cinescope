import mongoose from "mongoose";

const { Schema } = mongoose;

const reviewSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  movieId: { type: Schema.Types.ObjectId, ref: "Movie", required: true },
  body: { type: String, required: true, trim: true, minlength: 1, maxlength: 10000 },
  spoiler: { type: Boolean, default: false },
  status: { type: String, enum: ["pending", "published", "hidden", "removed"], default: "published" },
  likesCount: { type: Number, min: 0, default: 0 },
  helpfulCount: { type: Number, min: 0, default: 0 },
  commentsCount: { type: Number, min: 0, default: 0 },
}, { timestamps: true, collection: "reviews" });

reviewSchema.index({ movieId: 1, status: 1, createdAt: -1 });
reviewSchema.index({ userId: 1, createdAt: -1 });

export const Review = mongoose.models.Review ?? mongoose.model("Review", reviewSchema, "reviews");

const reviewLikeSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  reviewId: { type: Schema.Types.ObjectId, ref: "Review", required: true },
}, { timestamps: true, collection: "review_likes" });

reviewLikeSchema.index({ userId: 1, reviewId: 1 }, { unique: true });
reviewLikeSchema.index({ reviewId: 1, createdAt: -1 });

export const ReviewLike = mongoose.models.ReviewLike
  ?? mongoose.model("ReviewLike", reviewLikeSchema, "review_likes");

const reviewHelpfulSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  reviewId: { type: Schema.Types.ObjectId, ref: "Review", required: true },
}, { timestamps: true, collection: "review_helpful_votes" });

reviewHelpfulSchema.index({ userId: 1, reviewId: 1 }, { unique: true });
reviewHelpfulSchema.index({ reviewId: 1, createdAt: -1 });

export const ReviewHelpful = mongoose.models.ReviewHelpful
  ?? mongoose.model("ReviewHelpful", reviewHelpfulSchema, "review_helpful_votes");

const ratingSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  movieId: { type: Schema.Types.ObjectId, ref: "Movie", required: true },
  value: { type: Number, required: true, min: 1, max: 10 },
  verified: { type: Boolean, default: false },
}, { timestamps: true, collection: "ratings" });

ratingSchema.index({ userId: 1, movieId: 1 }, { unique: true });
ratingSchema.index({ movieId: 1, value: -1 });

export const Rating = mongoose.models.Rating ?? mongoose.model("Rating", ratingSchema, "ratings");

const expectationSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  movieId: { type: Schema.Types.ObjectId, ref: "Movie", required: true },
  expectedRating: { type: Number, required: true, min: 1, max: 10 },
  excitementScore: { type: Number, min: 1, max: 5, default: null },
  prediction: { type: String, enum: ["hit", "average", "flop"], required: true },
  actualRatingAtRelease: { type: Number, min: 0, max: 10, default: null },
}, { timestamps: true, collection: "expectations" });

expectationSchema.index({ userId: 1, movieId: 1 }, { unique: true });
expectationSchema.index({ movieId: 1, prediction: 1 });

export const Expectation = mongoose.models.Expectation
  ?? mongoose.model("Expectation", expectationSchema, "expectations");

const releaseReminderSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  movieId: { type: Schema.Types.ObjectId, ref: "Movie", required: true },
  releaseDate: { type: String, required: true },
  releaseDateSource: { type: String, enum: ["TMDB", "official"], required: true },
  releaseDateSourceUrl: { type: String, required: true },
  leadDays: { type: Number, enum: [0, 1, 7, 30], required: true, default: 7 },
  remindAt: { type: Date, required: true },
  enabled: { type: Boolean, default: true, required: true },
}, { timestamps: true, collection: "release_reminders" });

releaseReminderSchema.index({ userId: 1, movieId: 1 }, { unique: true });
releaseReminderSchema.index({ enabled: 1, remindAt: 1 });

export const ReleaseReminder = mongoose.models.ReleaseReminder
  ?? mongoose.model("ReleaseReminder", releaseReminderSchema, "release_reminders");

const commentSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  targetType: { type: String, enum: ["movie", "review", "post"], required: true },
  targetId: { type: Schema.Types.ObjectId, required: true },
  parentCommentId: { type: Schema.Types.ObjectId, ref: "Comment", default: null },
  body: { type: String, required: true, trim: true, minlength: 1, maxlength: 5000 },
  spoiler: { type: Boolean, default: false },
  likesCount: { type: Number, min: 0, default: 0 },
  status: { type: String, enum: ["published", "hidden", "removed"], default: "published" },
}, { timestamps: true, collection: "comments" });

commentSchema.index({ targetType: 1, targetId: 1, createdAt: 1 });
commentSchema.index({ userId: 1, createdAt: -1 });

export const Comment = mongoose.models.Comment ?? mongoose.model("Comment", commentSchema, "comments");
