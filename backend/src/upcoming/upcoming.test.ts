import assert from "node:assert/strict";
import { describe, it } from "node:test";
import request from "supertest";
import { createApp } from "../app.ts";
import type { AuthRepository } from "../auth/repository.ts";
import type { UpcomingRepository } from "./repository.ts";

const emptyAuthRepository: AuthRepository = {
  async createUser() { throw new Error("not used"); },
  async findByEmail() { return null; },
  async findById() { return null; },
  async setPasswordReset() {},
  async consumePasswordReset() { return null; },
  async incrementTokenVersion() {},
};

const upcomingRepository: UpcomingRepository = {
  async listRecentlyAdded(input) {
    return {
      page: input.page,
      totalPages: 1,
      totalResults: 0,
      results: [],
    };
  },
  async getExpectationSummary() {
    return {
      expectedRating: null,
      excitementScore: null,
      count: 0,
      predictions: { hit: 0, average: 0, flop: 0 },
      actualRating: null,
      actualVoteCount: 0,
      myExpectation: null,
    };
  },
  async setExpectation() {
    throw new Error("not used");
  },
  async removeExpectation() {
    return false;
  },
  async listMyExpectations() {
    return [];
  },
  async listExpectationLeaderboard() {
    return [];
  },
  async listMyReminders() {
    return [];
  },
  async setReminder() {
    throw new Error("not used");
  },
  async removeReminder() {
    return false;
  },
};

describe("upcoming and expectations API", () => {
  const app = createApp({
    upcoming: {
      repository: upcomingRepository,
      authRepository: emptyAuthRepository,
      jwtSecret: "a-secure-test-secret-that-is-long-enough",
    },
  });

  it("validates and accepts language and region filters on recently added releases", async () => {
    const response = await request(app)
      .get("/api/upcoming/recently-added?page=2&region=IN&original_language=ta");
    const invalid = await request(app)
      .get("/api/upcoming/recently-added?original_language=tamil");

    assert.equal(response.status, 200);
    assert.equal(response.body.page, 2);
    assert.equal(invalid.status, 400);
    assert.equal(invalid.body.error.code, "INVALID_REQUEST");
  });

  it("returns expectation summaries without authentication and protects mutations", async () => {
    const summary = await request(app).get("/api/movies/42/expectations");
    const mutation = await request(app).put("/api/movies/42/expectations").send({
      expectedRating: 8,
      excitementScore: 4,
      prediction: "hit",
    });

    assert.equal(summary.status, 200);
    assert.equal(summary.body.count, 0);
    assert.equal(mutation.status, 401);
  });

  it("rejects malformed movie identifiers before calling the repository", async () => {
    const response = await request(app).get("/api/movies/not-a-number/expectations");
    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, "INVALID_REQUEST");
  });
});
