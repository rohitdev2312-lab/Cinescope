import mongoose from "mongoose";

const { Schema } = mongoose;

const communityPostSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  body: { type: String, required: true, trim: true, minlength: 1, maxlength: 10000 },
  movieId: { type: Schema.Types.ObjectId, ref: "Movie", default: null },
  postType: { type: String, enum: ["discussion", "poll"], default: "discussion" },
  spoiler: { type: Boolean, default: false },
  likesCount: { type: Number, min: 0, default: 0 },
  commentsCount: { type: Number, min: 0, default: 0 },
  status: { type: String, enum: ["published", "hidden", "removed"], default: "published" },
}, { timestamps: true, collection: "community_posts" });

communityPostSchema.index({ status: 1, createdAt: -1 });
communityPostSchema.index({ userId: 1, createdAt: -1 });

export const CommunityPost = mongoose.models.CommunityPost
  ?? mongoose.model("CommunityPost", communityPostSchema, "community_posts");

const communityPostLikeSchema = new Schema({
  postId: { type: Schema.Types.ObjectId, ref: "CommunityPost", required: true },
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true, collection: "community_post_likes" });

communityPostLikeSchema.index({ postId: 1, userId: 1 }, { unique: true });

export const CommunityPostLike = mongoose.models.CommunityPostLike
  ?? mongoose.model("CommunityPostLike", communityPostLikeSchema, "community_post_likes");

const pollOptionSchema = new Schema({
  label: { type: String, required: true, trim: true, maxlength: 160 },
}, { _id: true });

const pollSchema = new Schema({
  postId: { type: Schema.Types.ObjectId, ref: "CommunityPost", required: true, unique: true },
  question: { type: String, required: true, trim: true, maxlength: 300 },
  options: { type: [pollOptionSchema], required: true, validate: [(value: unknown[]) => value.length >= 2, "A poll needs at least two options."] },
  endsAt: { type: Date, default: null },
  status: { type: String, enum: ["open", "closed"], default: "open" },
}, { timestamps: true, collection: "polls" });

pollSchema.index({ status: 1, endsAt: 1 });

export const Poll = mongoose.models.Poll ?? mongoose.model("Poll", pollSchema, "polls");

const pollVoteSchema = new Schema({
  pollId: { type: Schema.Types.ObjectId, ref: "Poll", required: true },
  optionId: { type: Schema.Types.ObjectId, required: true },
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true, collection: "poll_votes" });

pollVoteSchema.index({ pollId: 1, userId: 1 }, { unique: true });
pollVoteSchema.index({ pollId: 1, optionId: 1 });

export const PollVote = mongoose.models.PollVote ?? mongoose.model("PollVote", pollVoteSchema, "poll_votes");

const reportSchema = new Schema({
  reporterId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  targetType: { type: String, enum: ["review", "comment", "post", "user"], required: true },
  targetId: { type: Schema.Types.ObjectId, required: true },
  reason: { type: String, enum: ["spam", "abuse", "spoiler", "misinformation", "other"], required: true },
  details: { type: String, maxlength: 1000, default: "" },
  status: { type: String, enum: ["open", "reviewing", "resolved", "dismissed"], default: "open" },
  resolvedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  resolvedAt: { type: Date, default: null },
}, { timestamps: true, collection: "reports" });

reportSchema.index({ status: 1, createdAt: 1 });
reportSchema.index({ reporterId: 1, createdAt: -1 });

export const Report = mongoose.models.Report ?? mongoose.model("Report", reportSchema, "reports");

const notificationSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  actorId: { type: Schema.Types.ObjectId, ref: "User", default: null },
  kind: {
    type: String,
    enum: ["release_reminder", "release", "comment", "reply", "like", "follow", "watchlist_update"],
    required: true,
  },
  resourceType: { type: String, enum: ["movie", "review", "comment", "post", "user"], default: null },
  resourceId: { type: Schema.Types.ObjectId, default: null },
  message: { type: String, maxlength: 500, default: "" },
  readAt: { type: Date, default: null },
}, { timestamps: true, collection: "notifications" });

notificationSchema.index({ userId: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, readAt: 1, createdAt: -1 });

export const Notification = mongoose.models.Notification
  ?? mongoose.model("Notification", notificationSchema, "notifications");
