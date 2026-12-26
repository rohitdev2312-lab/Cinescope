import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import request from "supertest";
import { createApp } from "./app.ts";
import { createTmdbCatalog, TmdbUpstreamError, type MovieCatalog } from "./tmdb.ts";
import type { MovieRepository } from "./database/movieRepository.ts";

const originalToken = process.env.TMDB_ACCESS_TOKEN;

afterEach(() => {
  if (originalToken === undefined) delete process.env.TMDB_ACCESS_TOKEN;
  else process.env.TMDB_ACCESS_TOKEN = originalToken;
});

function mockCatalog(overrides: Partial<MovieCatalog> = {}): MovieCatalog {
  return {
    listMovies: async () => ({ page: 1, totalPages: 1, totalResults: 0, results: [] }),
    searchMovies: async () => ({ page: 1, totalPages: 1, totalResults: 0, results: [] }),
    getMovieDetails: async () => {
      throw new Error("not found in test provider");
    },
    getLanguages: async () => [],
    ...overrides,
  };
}

describe("movie API routes", () => {
  it("rejects state-changing requests from browser origins outside the CORS allowlist", async () => {
    const app = createApp({
      catalog: mockCatalog(),
      corsOrigins: ["https://app.example.com"],
    });
    const response = await request(app)
      .post("/api/auth/logout")
      .set("Origin", "https://evil.example")
      .send({});

    assert.equal(response.status, 403);
    assert.equal(response.body.error.code, "ORIGIN_NOT_ALLOWED");
  });

  it("returns explicit health state and rejects protected community routes without a session", async () => {
    const app = createApp({ catalog: mockCatalog() });
    const health = await request(app).get("/api/health");
    const community = await request(app).post("/api/community/posts").send({ body: "Test", spoiler: false });
    const notifications = await request(app).get("/api/notifications");
    const admin = await request(app).get("/api/admin/summary");

    assert.equal(health.status, 200);
    assert.equal(typeof health.body.ready, "boolean");
    assert.equal(health.body.database.status, "not_configured");
    assert.equal(community.status, 401);
    assert.equal(notifications.status, 401);
    assert.equal(admin.status, 401);
  });
  it("rejects a search with no query instead of returning a success-shaped empty result", async () => {
    const response = await request(createApp({ catalog: mockCatalog() })).get("/api/movies/search");
    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, "INVALID_REQUEST");
  });

  it("validates the trending window and language inputs", async () => {
    const response = await request(createApp({ catalog: mockCatalog() }))
      .get("/api/movies/trending?time_window=month&language=bad-code");
    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, "INVALID_REQUEST");
  });

  it("passes valid search parameters to the provider and declares TMDB attribution", async () => {
    let received: { query: string; page: number; language?: string } | undefined;
    const catalog = mockCatalog({
      searchMovies: async (query, options) => {
        received = { query, page: options.page, language: options.language };
        return { page: 2, totalPages: 3, totalResults: 21, results: [] };
      },
    });

    const response = await request(createApp({ catalog }))
      .get("/api/movies/search?q=spirited%20away&page=2&language=ja-JP");
    assert.equal(response.status, 200);
    assert.deepEqual(received, { query: "spirited away", page: 2, language: "ja-JP" });
    assert.equal(response.body.source, "TMDB");
    assert.match(response.body.attribution, /not endorsed or certified by TMDB/);
  });

  it("supports catalog and upcoming aliases with their intended TMDB categories", async () => {
    const categories: string[] = [];
    const catalog = mockCatalog({
      listMovies: async (category, options) => {
        categories.push(`${category}:${options.page}:${options.region ?? ""}`);
        return { page: options.page, totalPages: 1, totalResults: 0, results: [] };
      },
    });

    it("validates and forwards original-language filters for upcoming movies", async () => {
      let receivedLanguage: string | undefined;
      const catalog = mockCatalog({
        listMovies: async (_category, options) => {
          receivedLanguage = options.originalLanguage;
          return { page: 1, totalPages: 1, totalResults: 0, results: [] };
        },
      });
      const response = await request(createApp({ catalog }))
        .get("/api/movies/upcoming?original_language=ta");
      const invalid = await request(createApp({ catalog }))
        .get("/api/movies/upcoming?original_language=tamil");

      assert.equal(response.status, 200);
      assert.equal(receivedLanguage, "ta");
      assert.equal(invalid.status, 400);
    });

    const listResponse = await request(createApp({ catalog })).get("/api/movies?page=2&region=IN");
    const upcomingResponse = await request(createApp({ catalog })).get("/api/upcoming?time_window=day");

    assert.equal(listResponse.status, 200);
    assert.equal(upcomingResponse.status, 200);
    assert.deepEqual(categories, ["popular:2:IN", "upcoming:1:"]);
  });

  it("persists TMDB list summaries when a Mongo repository is configured", async () => {
    let persistedCount = 0;
    const catalog = mockCatalog({
      listMovies: async () => ({
        page: 1,
        totalPages: 1,
        totalResults: 1,
        results: [{
          id: "42",
          title: "Test Film",
          originalTitle: "Test Film",
          overview: "",
          releaseDate: null,
          originalLanguage: "en",
          genres: [],
          posterUrl: null,
          backdropUrl: null,
          tmdbVoteAverage: null,
          tmdbVoteCount: 0,
          popularity: 0,
        }],
      }),
    });
    const movieRepository: MovieRepository = {
      saveSummaries: async (items) => { persistedCount = items.length; },
      saveDetails: async () => {},
    };

    const response = await request(createApp({ catalog, movieRepository })).get("/api/movies");

    assert.equal(response.status, 200);
    assert.equal(persistedCount, 1);
  });

  it("reports a missing server-side TMDB token as a service configuration error", async () => {
    delete process.env.TMDB_ACCESS_TOKEN;
    const app = createApp({ catalog: createTmdbCatalog(undefined) });
    const response = await request(app).get("/api/movies/popular");
    assert.equal(response.status, 503);
    assert.equal(response.body.error.code, "TMDB_NOT_CONFIGURED");
  });

  it("returns a not-found response for an unknown TMDB movie id", async () => {
    const catalog = mockCatalog({
      getMovieDetails: async () => {
        throw new TmdbUpstreamError("TMDB returned an unsuccessful response (404).", 404);
      },
    });
    const response = await request(createApp({ catalog })).get("/api/movies/12345");
    assert.equal(response.status, 404);
    assert.equal(response.body.error.code, "MOVIE_NOT_FOUND");
  });

  it("rejects malformed movie ids before contacting TMDB", async () => {
    let called = false;
    const catalog = mockCatalog({
      getMovieDetails: async () => {
        called = true;
        throw new Error("should not be called");
      },
    });
    const response = await request(createApp({ catalog })).get("/api/movies/not-a-number");
    assert.equal(response.status, 400);
    assert.equal(called, false);
  });
});
