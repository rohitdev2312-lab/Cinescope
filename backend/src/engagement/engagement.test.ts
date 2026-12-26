import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SignJWT } from "jose";
import request from "supertest";
import { createApp } from "../app.ts";
import type { AuthAccount, AuthRepository } from "../auth/repository.ts";
import type {
  EngagementRepository,
  RatingSummary,
  ReviewComment,
  ReviewPage,
  ReviewRecord,
  TopRatedRecord,
  UserRatingRecord,
} from "./repository.ts";

const user: AuthAccount = {
  id: "64a1b2c3d4e5f67890123456",
  username: "FilmFan",
  email: "fan@example.com",
  role: "user",
  isActive: true,
  tokenVersion: 0,
};
const review: ReviewRecord = {
  id: "74a1b2c3d4e5f67890123456",
  movieId: 42,
  movieTitle: "Test Film",
  posterUrl: null,
  userId: user.id,
  username: user.username,
  body: "A thoughtful film.",
  spoiler: false,
  likesCount: 0,
  helpfulCount: 0,
  commentsCount: 0,
  likedByMe: false,
  helpfulByMe: false,
  isOwner: true,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

class MemoryEngagementRepository implements EngagementRepository {
  ratings = new Map<string, number>();
  savedReview: ReviewRecord | null = null;
  actions = new Set<string>();

  async getRatingSummary(movieId: number, userId?: string): Promise<RatingSummary> {
    const values = [...this.ratings.entries()]
      .filter(([key]) => key.endsWith(`:${movieId}`))
      .map(([, value]) => value);
    const distribution = Object.fromEntries(Array.from({ length: 10 }, (_, index) => [String(index + 1), 0]));
    values.forEach((value) => { distribution[String(value)] += 1; });
    const mine = userId ? this.ratings.get(`${userId}:${movieId}`) ?? null : null;
    return {
      average: values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null,
      count: values.length,
      verifiedCount: 0,
      distribution,
      myRating: mine,
    };
  }

  async setRating(userId: string, movieId: number, value: number): Promise<RatingSummary> {
    this.ratings.set(`${userId}:${movieId}`, value);
    return this.getRatingSummary(movieId, userId);
  }

  async removeRating(userId: string, movieId: number): Promise<boolean> {
    return this.ratings.delete(`${userId}:${movieId}`);
  }

  async listReviews(): Promise<ReviewPage> {
    const results = this.savedReview ? [this.savedReview] : [];
    return { page: 1, totalPages: results.length ? 1 : 0, totalResults: results.length, results };
  }

  async createReview(_userId: string, movieId: number, body: string, spoiler: boolean): Promise<ReviewRecord> {
    this.savedReview = { ...review, movieId, body, spoiler };
    return this.savedReview;
  }

  async updateReview(
    userId: string,
    reviewId: string,
    body: string,
    spoiler: boolean,
  ): Promise<ReviewRecord | null> {
    if (!this.savedReview || this.savedReview.id !== reviewId || this.savedReview.userId !== userId) return null;
    this.savedReview = { ...this.savedReview, body, spoiler };
    return this.savedReview;
  }

  async deleteReview(userId: string, reviewId: string): Promise<boolean> {
    if (!this.savedReview || this.savedReview.id !== reviewId || this.savedReview.userId !== userId) return false;
    this.savedReview = null;
    return true;
  }

  async setReviewAction(
    userId: string,
    reviewId: string,
    action: "like" | "helpful",
    active: boolean,
  ): Promise<{ active: boolean; count: number } | null> {
    if (!this.savedReview || this.savedReview.id !== reviewId) return null;
    const key = `${userId}:${reviewId}:${action}`;
    if (active) this.actions.add(key);
    else this.actions.delete(key);
    return { active, count: [...this.actions].filter((item) => item.endsWith(`:${action}`)).length };
  }

  async listComments(): Promise<ReviewComment[] | null> {
    return this.savedReview ? [] : null;
  }

  async createComment(
    userId: string,
    _reviewId: string,
    body: string,
    spoiler: boolean,
  ): Promise<ReviewComment | null> {
    if (!this.savedReview) return null;
    return {
      id: "84a1b2c3d4e5f67890123456",
      userId,
      username: user.username,
      body,
      spoiler,
      isOwner: true,
      createdAt: new Date().toISOString(),
    };
  }

  async deleteComment(): Promise<boolean> {
    return false;
  }

  async listMyRatings(): Promise<{ page: number; totalPages: number; totalResults: number; results: UserRatingRecord[] }> {
    return { page: 1, totalPages: 0, totalResults: 0, results: [] };
  }

  async listTopRated(): Promise<{ page: number; totalPages: number; totalResults: number; results: TopRatedRecord[] }> {
    return { page: 1, totalPages: 0, totalResults: 0, results: [] };
  }
}

async function setup() {
  const secret = "review-test-secret-more-than-thirty-two-bytes";
  const authRepository: AuthRepository = {
    createUser: async () => user,
    findByEmail: async () => user,
    findById: async (id) => id === user.id ? user : null,
    setPasswordReset: async () => {},
    consumePasswordReset: async () => null,
    incrementTokenVersion: async () => {},
  };
  const token = await new SignJWT({ ver: user.tokenVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(new TextEncoder().encode(secret));
  const repository = new MemoryEngagementRepository();
  const app = createApp({
    auth: { repository: authRepository, jwtSecret: secret },
    engagement: { repository, authRepository, jwtSecret: secret },
  });
  return { app, repository, cookie: `cinescope_session=${token}` };
}

describe("ratings and review API", () => {
  it("requires authentication and keeps one editable rating per user/movie", async () => {
    const { app, repository, cookie } = await setup();
    const initial = await request(app).get("/api/movies/42/ratings");
    assert.equal(initial.status, 200);
    assert.equal(initial.body.count, 0);

    const unauthenticated = await request(app).put("/api/movies/42/ratings").send({ value: 8 });
    assert.equal(unauthenticated.status, 401);

    const invalid = await request(app).put("/api/movies/42/ratings")
      .set("Cookie", cookie)
      .send({ value: 11 });
    assert.equal(invalid.status, 400);

    await request(app).put("/api/movies/42/ratings").set("Cookie", cookie).send({ value: 8 });
    const updated = await request(app).put("/api/movies/42/ratings")
      .set("Cookie", cookie)
      .send({ value: 9 });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.count, 1);
    assert.equal(updated.body.myRating, 9);
    assert.equal((await repository.getRatingSummary(42)).count, 1);
  });

  it("supports multiple spoiler-aware reviews, owner edits, and idempotent votes", async () => {
    const { app, repository, cookie } = await setup();
    const created = await request(app).post("/api/movies/42/reviews")
      .set("Cookie", cookie)
      .send({ body: "A plot-turning take.", spoiler: true });
    assert.equal(created.status, 201);
    assert.equal(created.body.review.spoiler, true);

    const edited = await request(app).patch(`/api/reviews/${review.id}`)
      .set("Cookie", cookie)
      .send({ body: "Updated without the reveal.", spoiler: false });
    assert.equal(edited.status, 200);
    assert.equal(edited.body.review.spoiler, false);

    const liked = await request(app).put(`/api/reviews/${review.id}/like`).set("Cookie", cookie);
    const repeatedLike = await request(app).put(`/api/reviews/${review.id}/like`).set("Cookie", cookie);
    assert.equal(liked.body.count, 1);
    assert.equal(repeatedLike.body.count, 1);

    const helpful = await request(app).put(`/api/reviews/${review.id}/helpful`).set("Cookie", cookie);
    assert.equal(helpful.body.count, 1);
    assert.equal(repository.actions.size, 2);

    const comment = await request(app).post(`/api/reviews/${review.id}/comments`)
      .set("Cookie", cookie)
      .send({ body: "A useful detail.", spoiler: false });
    assert.equal(comment.status, 201);
    assert.equal(comment.body.comment.body, "A useful detail.");
  });

  it("rejects edits by a different account and validates malformed IDs", async () => {
    const { app, repository, cookie } = await setup();
    const malformed = await request(app).patch("/api/reviews/not-an-object-id")
      .set("Cookie", cookie)
      .send({ body: "Cannot edit this.", spoiler: false });
    assert.equal(malformed.status, 400);
    assert.equal(malformed.body.error.code, "INVALID_REQUEST");

    repository.savedReview = { ...review, userId: "another-user", isOwner: false };
    const unauthorizedOwner = await request(app).patch(`/api/reviews/${review.id}`)
      .set("Cookie", cookie)
      .send({ body: "Some other user’s review.", spoiler: false });
    assert.equal(unauthorizedOwner.status, 404);
  });
});
