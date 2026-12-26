import assert from "node:assert/strict";
import mongoose, { type Model } from "mongoose";
import { describe, it } from "node:test";
import {
  allModels,
  BattleVote,
  Follow,
  Movie,
  Rating,
  ReleaseReminder,
  Review,
  ReviewHelpful,
  ReviewLike,
  User,
} from "./index.ts";

const { Types } = mongoose;
function hasUniqueIndex<T>(model: Model<T>, expectedKeys: Record<string, 1 | -1>): boolean {
  return model.schema.indexes().some(([keys, options]) =>
    options.unique === true
    && Object.keys(expectedKeys).every((key) => keys[key] === expectedKeys[key]),
  );
}

describe("CineScope MongoDB schemas", () => {
  it("declares every requested collection with an explicit Mongo collection name", () => {
    const collectionNames = new Set(allModels.map((model) => model.collection.collectionName));
    for (const collectionName of [
      "users",
      "movies",
      "reviews",
      "review_likes",
      "review_helpful_votes",
      "ratings",
      "expectations",
      "release_reminders",
      "watchlists",
      "favourites",
      "comments",
      "community_posts",
      "polls",
      "notifications",
      "chat_sessions",
      "chat_messages",
      "reports",
      "battle_votes",
      "follows",
      "custom_collections",
    ]) {
      assert.ok(collectionNames.has(collectionName), `Missing collection ${collectionName}`);
    }
  });

  it("enforces one rating per user and movie while allowing multiple reviews", () => {
    assert.equal(hasUniqueIndex(Rating, { userId: 1, movieId: 1 }), true);
    assert.equal(hasUniqueIndex(ReleaseReminder, { userId: 1, movieId: 1 }), true);
    assert.equal(hasUniqueIndex(ReviewLike, { userId: 1, reviewId: 1 }), true);
    assert.equal(hasUniqueIndex(ReviewHelpful, { userId: 1, reviewId: 1 }), true);
    const reviewUniqueIndexes = Review.schema.indexes().filter(([, options]) => options.unique === true);
    assert.equal(reviewUniqueIndexes.length, 0);
    assert.notEqual(Rating.collection.collectionName, Review.collection.collectionName);
  });

  it("keeps TMDB records unique and user email unique", () => {
    assert.equal(hasUniqueIndex(Movie, { tmdbId: 1 }), true);
    assert.equal(hasUniqueIndex(User, { email: 1 }), true);
  });

  it("requires a source URL for independently recorded regional release dates", async () => {
    const movie = new Movie({
      tmdbId: 4321,
      title: "Test Film",
      releaseDates: [{ region: "IN", date: "2027-01-02", type: 3, source: "official" }],
    });

    await assert.rejects(
      movie.validate(),
      (error: unknown) => error instanceof mongoose.Error.ValidationError
        && Boolean(error.errors["releaseDates.0.sourceUrl"]),
    );
  });

  it("rejects ratings outside the 1–10 range", async () => {
    const rating = new Rating({
      userId: new Types.ObjectId(),
      movieId: new Types.ObjectId(),
      value: 10.1,
    });

    await assert.rejects(
      rating.validate(),
      (error: unknown) => error instanceof mongoose.Error.ValidationError
        && Boolean(error.errors.value),
    );
  });

  it("rejects self-follows and battles of a movie against itself", async () => {
    const userId = new Types.ObjectId();
    const follow = new Follow({ followerId: userId, followingId: userId });
    await assert.rejects(
      follow.validate(),
      (error: unknown) => error instanceof mongoose.Error.ValidationError
        && error.errors.followingId?.message.includes("cannot follow themselves") === true,
    );

    const movieId = new Types.ObjectId();
    const vote = new BattleVote({
      userId,
      movieAId: movieId,
      movieBId: movieId,
      winnerMovieId: movieId,
    });
    await assert.rejects(
      vote.validate(),
      (error: unknown) => error instanceof mongoose.Error.ValidationError
        && Boolean(error.errors.movieBId),
    );
  });
});
