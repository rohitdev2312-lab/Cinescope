import mongoose from "mongoose";
import type { Types as MongooseTypes } from "mongoose";

const { Schema, Types } = mongoose;

const userPreferencesSchema = new Schema({
  languages: { type: [String], default: [] },
  defaultLanguage: { type: String, default: "" },
  audioPreference: { type: String, enum: ["all", "original", "dubbed"], default: "all" },
}, { _id: false });

const userSchema = new Schema({
  username: { type: String, required: true, trim: true, minlength: 2, maxlength: 30 },
  email: { type: String, required: true, trim: true, lowercase: true },
  passwordHash: { type: String, select: false },
  passwordResetTokenHash: { type: String, select: false },
  passwordResetExpiresAt: { type: Date, select: false },
  tokenVersion: { type: Number, default: 0, required: true },
  authProvider: { type: String, enum: ["email", "google"], default: "email", required: true },
  role: { type: String, enum: ["user", "admin"], default: "user", required: true },
  avatarUrl: { type: String, default: "" },
  bio: { type: String, maxlength: 500, default: "" },
  preferences: { type: userPreferencesSchema, default: () => ({}) },
  isActive: { type: Boolean, default: true },
}, { timestamps: true, collection: "users" });

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ username: 1 }, { unique: true });

export const User = mongoose.models.User ?? mongoose.model("User", userSchema, "users");

type FollowRecord = {
  followerId: MongooseTypes.ObjectId;
  followingId: MongooseTypes.ObjectId;
};

const followSchema = new Schema<FollowRecord>({
  followerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  followingId: {
    type: Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
}, { timestamps: true, collection: "follows" });

followSchema.pre("validate", function () {
  if (this.followerId.equals(this.followingId)) {
    this.invalidate("followingId", "Users cannot follow themselves.");
  }
});

followSchema.index({ followerId: 1, followingId: 1 }, { unique: true });
followSchema.index({ followingId: 1, createdAt: -1 });

export const Follow = mongoose.models.Follow ?? mongoose.model("Follow", followSchema, "follows");
