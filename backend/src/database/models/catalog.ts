import mongoose from "mongoose";

const { Schema } = mongoose;

const regionalReleaseSchema = new Schema({
  region: { type: String, required: true, uppercase: true, minlength: 2, maxlength: 2 },
  date: { type: String, required: true },
  type: { type: Number, min: 1, max: 6 },
  source: { type: String, enum: ["TMDB", "official"], required: true },
  sourceUrl: {
    type: String,
    required: true,
    trim: true,
    validate: {
      validator: (value: string) => /^https?:\/\//i.test(value),
      message: "Release-date source URLs must use HTTP or HTTPS.",
    },
  },
  verifiedAt: { type: Date },
}, { _id: false });

const dubbedVersionSchema = new Schema({
  language: { type: String, required: true },
  region: { type: String, uppercase: true, minlength: 2, maxlength: 2 },
  audioAvailable: { type: Boolean, default: false },
  subtitlesAvailable: { type: Boolean, default: false },
  source: { type: String, required: true },
  verifiedAt: { type: Date },
}, { _id: false });

const streamingProviderSchema = new Schema({
  name: { type: String, required: true },
  region: { type: String, required: true, uppercase: true, minlength: 2, maxlength: 2 },
  availability: { type: String, enum: ["subscription", "rent", "buy"], required: true },
  link: { type: String, default: "" },
  source: { type: String, enum: ["JustWatch"], required: true },
  checkedAt: { type: Date },
}, { _id: false });

const movieSchema = new Schema({
  tmdbId: { type: Number, required: true, min: 1 },
  title: { type: String, required: true, trim: true },
  originalTitle: { type: String, default: "" },
  overview: { type: String, default: "" },
  releaseDate: { type: String, default: null },
  releaseDates: { type: [regionalReleaseSchema], default: [] },
  runtime: { type: Number, min: 0, default: null },
  genres: { type: [String], default: [] },
  originalLanguage: { type: String, default: "" },
  spokenLanguages: { type: [String], default: [] },
  dubbedVersions: { type: [dubbedVersionSchema], default: [] },
  posterUrl: { type: String, default: null },
  backdropUrl: { type: String, default: null },
  director: { type: String, default: "" },
  cast: { type: [String], default: [] },
  productionCompanies: { type: [String], default: [] },
  productionCountries: { type: [String], default: [] },
  trailerUrl: { type: String, default: null },
  streamingProviders: { type: [streamingProviderSchema], default: [] },
  tmdbVoteAverage: { type: Number, min: 0, max: 10, default: null },
  tmdbVoteCount: { type: Number, min: 0, default: 0 },
  popularity: { type: Number, min: 0, default: 0 },
  metadataSource: { type: String, enum: ["TMDB"], default: "TMDB", required: true },
  lastSyncedAt: { type: Date, default: Date.now },
}, { timestamps: true, collection: "movies" });

movieSchema.index({ tmdbId: 1 }, { unique: true });
movieSchema.index({ originalLanguage: 1, releaseDate: -1 });
movieSchema.index({ genres: 1, tmdbVoteAverage: -1 });
movieSchema.index({ title: "text", originalTitle: "text" }, { weights: { title: 5, originalTitle: 3 } });

export const Movie = mongoose.models.Movie ?? mongoose.model("Movie", movieSchema, "movies");
