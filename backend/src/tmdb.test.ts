import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createTmdbCatalog, TmdbNotConfiguredError, type MoviePage } from "./tmdb.ts";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("TMDB catalog adapter", () => {
  it("keeps the read token in the server request and normalizes TMDB movie records", async () => {
    const calls: Array<{ url: URL; authorization: string | null }> = [];
    const fetcher: typeof fetch = async (input, init) => {
      const url = new URL(input.toString());
      calls.push({
        url,
        authorization: new Headers(init?.headers).get("Authorization"),
      });

      if (url.pathname.endsWith("/genre/movie/list")) {
        return jsonResponse({ genres: [{ id: 18, name: "Drama" }] });
      }

      return jsonResponse({
        page: 1,
        total_pages: 1,
        total_results: 1,
        results: [{
          id: 872585,
          title: "Oppenheimer",
          original_title: "Oppenheimer",
          overview: "A film overview.",
          release_date: "2023-07-19",
          original_language: "en",
          genre_ids: [18],
          poster_path: "/poster.jpg",
          backdrop_path: "/backdrop.jpg",
          vote_average: 8.1,
          vote_count: 100,
          popularity: 12.5,
        }],
      });
    };
    const catalog = createTmdbCatalog("server-only-test-token", fetcher);

    const result: MoviePage = await catalog.listMovies("popular", {
      page: 2,
      language: "en-US",
      timeWindow: "week",
    });

    assert.equal(result.results[0].id, "872585");
    assert.deepEqual(result.results[0].genres, ["Drama"]);
    assert.equal(result.results[0].posterUrl, "https://image.tmdb.org/t/p/w500/poster.jpg");
    assert.equal(result.results[0].tmdbVoteAverage, 8.1);
    assert.equal(calls.length, 2);
    assert.ok(calls.every((call) => call.authorization === "Bearer server-only-test-token"));
    assert.ok(calls.every((call) => !call.url.searchParams.has("api_key")));
  });

  it("extracts director, regional release dates, official YouTube trailer, and JustWatch provider links", async () => {
    const fetcher: typeof fetch = async () => jsonResponse({
      id: 12345,
      title: "A Sample Film",
      original_title: "A Sample Film",
      original_language: "ta",
      genres: [{ id: 18, name: "Drama" }],
      credits: {
        cast: [{ id: 51, name: "Sample Actor", character: "Lead", profile_path: "/cast.jpg" }],
        crew: [{ job: "Director", name: "Sample Director" }],
      },
      videos: {
        results: [
          { site: "YouTube", type: "Trailer", key: "unofficial", official: false },
          { site: "YouTube", type: "Trailer", key: "official", official: true },
        ],
      },
      release_dates: {
        results: [{ iso_3166_1: "IN", release_dates: [{ release_date: "2026-01-02T00:00:00.000Z", type: 3 }] }],
      },
      "watch/providers": {
        results: {
          IN: {
            link: "https://www.themoviedb.org/movie/12345/watch?locale=IN",
            flatrate: [{ provider_name: "Sample Stream" }],
          },
        },
      },
    });
    const catalog = createTmdbCatalog("server-only-test-token", fetcher);

    const result = await catalog.getMovieDetails("12345");

    assert.equal(result.credits.director, "Sample Director");
    assert.equal(result.trailerUrl, "https://www.youtube.com/watch?v=official");
    assert.deepEqual(result.releaseDates[0], {
      country: "IN",
      date: "2026-01-02T00:00:00.000Z",
      type: 3,
      source: "TMDB",
      sourceUrl: "https://www.themoviedb.org/movie/12345",
    });
    assert.deepEqual(result.watchProviders[0].flatrate, ["Sample Stream"]);
  });

  it("uses TMDB discover filters for language-specific upcoming releases", async () => {
    let receivedUrl: URL | undefined;
    const fetcher: typeof fetch = async (input) => {
      receivedUrl = new URL(input.toString());
      return jsonResponse({ page: 1, total_pages: 1, total_results: 0, results: [] });
    };
    const catalog = createTmdbCatalog("server-only-test-token", fetcher);

    await catalog.listMovies("upcoming", {
      page: 1,
      region: "IN",
      originalLanguage: "ta",
    });

    assert.equal(receivedUrl?.pathname, "/3/discover/movie");
    assert.equal(receivedUrl?.searchParams.get("with_original_language"), "ta");
    assert.equal(receivedUrl?.searchParams.get("region"), "IN");
    assert.equal(receivedUrl?.searchParams.get("sort_by"), "release_date.asc");
    assert.match(receivedUrl?.searchParams.get("release_date.gte") ?? "", /^\d{4}-\d{2}-\d{2}$/);
  });

  it("returns an explicit configuration error when no server token is set", async () => {
    const catalog = createTmdbCatalog(undefined);
    await assert.rejects(catalog.getLanguages(), TmdbNotConfiguredError);
  });
});
