import mongoose from "mongoose";

const { Schema } = mongoose;

const watchlistSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  movieId: { type: Schema.Types.ObjectId, ref: "Movie", required: true },
  addedAt: { type: Date, default: Date.now },
  reminderAt: { type: Date, default: null },
}, { timestamps: true, collection: "watchlists" });

watchlistSchema.index({ userId: 1, movieId: 1 }, { unique: true });
watchlistSchema.index({ userId: 1, addedAt: -1 });

export const Watchlist = mongoose.models.Watchlist ?? mongoose.model("Watchlist", watchlistSchema, "watchlists");

const favouriteSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  movieId: { type: Schema.Types.ObjectId, ref: "Movie", required: true },
  addedAt: { type: Date, default: Date.now },
}, { timestamps: true, collection: "favourites" });

favouriteSchema.index({ userId: 1, movieId: 1 }, { unique: true });
favouriteSchema.index({ userId: 1, addedAt: -1 });

export const Favourite = mongoose.models.Favourite ?? mongoose.model("Favourite", favouriteSchema, "favourites");

const collectionItemSchema = new Schema({
  movieId: { type: Schema.Types.ObjectId, ref: "Movie", required: true },
  addedAt: { type: Date, default: Date.now },
  note: { type: String, maxlength: 500, default: "" },
}, { _id: false });

const customCollectionSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  title: { type: String, required: true, trim: true, minlength: 1, maxlength: 80 },
  slug: { type: String, required: true, lowercase: true, trim: true },
  description: { type: String, maxlength: 500, default: "" },
  isPublic: { type: Boolean, default: false },
  items: { type: [collectionItemSchema], default: [] },
}, { timestamps: true, collection: "custom_collections" });

customCollectionSchema.index({ userId: 1, slug: 1 }, { unique: true });
customCollectionSchema.index({ userId: 1, updatedAt: -1 });

export const CustomCollection = mongoose.models.CustomCollection
  ?? mongoose.model("CustomCollection", customCollectionSchema, "custom_collections");
