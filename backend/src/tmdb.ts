export type MovieCategory = "trending" | "popular" | "top-rated" | "upcoming";

export type MovieQuery = {
  page: number;
  language?: string;
  region?: string;
  originalLanguage?: string;
};

export type TmdbMovie = {
  id: string;
  title: string;
  originalTitle: string;
  overview: string;
  releaseDate: string | null;
  originalLanguage: string;
  genres: string[];
  posterUrl: string | null;
  backdropUrl: string | null;
  tmdbVoteAverage: number | null;
  tmdbVoteCount: number;
  popularity: number;
};

export type MoviePage = {
  page: number;
  totalPages: number;
  totalResults: number;
  results: TmdbMovie[];
};

export type MovieCredits = {
  cast: Array<{ id: string; name: string; character: string; profileUrl: string | null }>;
  director: string | null;
};

export type MovieDetail = TmdbMovie & {
  runtime: number | null;
  productionCompanies: string[];
  productionCountries: Array<{ code: string; name: string }>;
  spokenLanguages: Array<{ code: string; name: string }>;
  credits: MovieCredits;
  trailerUrl: string | null;
  releaseDates: Array<{
    country: string;
    date: string;
    type: number;
    source: "TMDB";
    sourceUrl: string;
  }>;
  watchProviders: Array<{
    country: string;
    link: string;
    flatrate: string[];
    rent: string[];
    buy: string[];
  }>;
};

export type TmdbLanguage = {
  iso_639_1: string;
  english_name: string;
  name: string;
};

export type MovieCatalog = {
  listMovies(category: MovieCategory, query: MovieQuery & { timeWindow?: "day" | "week" }): Promise<MoviePage>;
  searchMovies(query: string, options: MovieQuery): Promise<MoviePage>;
  getMovieDetails(id: string): Promise<MovieDetail>;
  getLanguages(): Promise<TmdbLanguage[]>;
};

type TmdbMovieRecord = {
  id: number;
  title?: string;
  original_title?: string;
  overview?: string;
  release_date?: string;
  original_language?: string;
  genre_ids?: number[];
  poster_path?: string | null;
  backdrop_path?: string | null;
  vote_average?: number;
  vote_count?: number;
  popularity?: number;
};

type TmdbMoviePage = {
  page: number;
  total_pages: number;
  total_results: number;
  results: TmdbMovieRecord[];
};

type TmdbMovieGenres = { genres: Array<{ id: number; name: string }> };

type TmdbMovieDetailsRecord = TmdbMovieRecord & {
  genres?: Array<{ id: number; name: string }>;
  runtime?: number | null;
  production_companies?: Array<{ name: string }>;
  production_countries?: Array<{ iso_3166_1: string; name: string }>;
  spoken_languages?: Array<{ iso_639_1: string; english_name?: string; name: string }>;
  credits?: {
    cast?: Array<{ id: number; name: string; character?: string; profile_path?: string | null }>;
    crew?: Array<{ job: string; name: string }>;
  };
  videos?: { results?: Array<{ site: string; type: string; key: string; official?: boolean }> };
  release_dates?: {
    results?: Array<{
      iso_3166_1: string;
      release_dates: Array<{ release_date: string; type: number }>;
    }>;
  };
  "watch/providers"?: {
    results?: Record<
      string,
      {
        link?: string;
        flatrate?: Array<{ provider_name: string }>;
        rent?: Array<{ provider_name: string }>;
        buy?: Array<{ provider_name: string }>;
      }
    >;
  };
};

type TmdbSearchPage = TmdbMoviePage;
type FetchLike = typeof fetch;

const apiRoot = "https://api.themoviedb.org/3";
const imageRoot = "https://image.tmdb.org/t/p";
const responseCache = new Map<string, { expiresAt: number; body: unknown }>();
const cacheDurationMs = 5 * 60 * 1000;
const maxCacheEntries = 250;

export class TmdbNotConfiguredError extends Error {
  constructor() {
    super("TMDB_ACCESS_TOKEN is not configured on the backend.");
    this.name = "TmdbNotConfiguredError";
  }
}

export class TmdbUpstreamError extends Error {
  readonly upstreamStatus: number | undefined;

  constructor(message: string, upstreamStatus?: number) {
    super(message);
    this.name = "TmdbUpstreamError";
    this.upstreamStatus = upstreamStatus;
  }
}

export function createTmdbCatalog(
  token = process.env.TMDB_ACCESS_TOKEN,
  fetcher: FetchLike = fetch,
): MovieCatalog {
  async function request<T>(path: string, params: Record<string, string> = {}): Promise<T> {
    if (!token) throw new TmdbNotConfiguredError();

    const url = new URL(`${apiRoot}/${path}`);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);

    const cached = responseCache.get(url.toString());
    if (cached && cached.expiresAt > Date.now()) return cached.body as T;

    let response: Response;
    try {
      response = await fetcher(url, {
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
        signal: AbortSignal.timeout(10_000),
      });
    } catch (error) {
      const message = error instanceof Error && error.name === "TimeoutError"
        ? "TMDB did not respond before the request timed out."
        : "TMDB could not be reached. Please retry.";
      throw new TmdbUpstreamError(message);
    }

    if (!response.ok) {
      const message = response.status === 401 || response.status === 403
        ? "TMDB rejected the backend access token. Check TMDB_ACCESS_TOKEN."
        : `TMDB returned an unsuccessful response (${response.status}).`;
      throw new TmdbUpstreamError(message, response.status);
    }

    let body: T;
    try {
      body = (await response.json()) as T;
    } catch {
      throw new TmdbUpstreamError("TMDB returned a response that could not be read.", response.status);
    }

    if (responseCache.size >= maxCacheEntries) {
      const oldestKey = responseCache.keys().next().value;
      if (oldestKey) responseCache.delete(oldestKey);
    }
    responseCache.set(url.toString(), { expiresAt: Date.now() + cacheDurationMs, body });
    return body;
  }

  async function getGenres(): Promise<Map<number, string>> {
    const result = await request<TmdbMovieGenres>("genre/movie/list", { language: "en-US" });
    return new Map(result.genres.map((genre) => [genre.id, genre.name]));
  }

  function toSummary(record: TmdbMovieRecord, genreNames: Map<number, string>): TmdbMovie {
    return {
      id: String(record.id),
      title: record.title ?? "Untitled",
      originalTitle: record.original_title ?? record.title ?? "Untitled",
      overview: record.overview ?? "",
      releaseDate: record.release_date || null,
      originalLanguage: record.original_language ?? "",
      genres: (record.genre_ids ?? []).flatMap((id) => {
        const name = genreNames.get(id);
        return name ? [name] : [];
      }),
      posterUrl: record.poster_path ? `${imageRoot}/w500${record.poster_path}` : null,
      backdropUrl: record.backdrop_path ? `${imageRoot}/w1280${record.backdrop_path}` : null,
      tmdbVoteAverage: typeof record.vote_average === "number" ? record.vote_average : null,
      tmdbVoteCount: record.vote_count ?? 0,
      popularity: record.popularity ?? 0,
    };
  }

  async function listMovies(
    category: MovieCategory,
    query: MovieQuery & { timeWindow?: "day" | "week" },
  ): Promise<MoviePage> {
    const params: Record<string, string> = {
      page: String(query.page),
      language: query.language ?? "en-US",
    };
    if (query.region) params.region = query.region;

    let endpoint: string;
    if (category === "trending") {
      endpoint = `trending/movie/${query.timeWindow ?? "week"}`;
    } else if (category === "upcoming" && query.originalLanguage) {
      endpoint = "discover/movie";
      params.with_original_language = query.originalLanguage;
      params["release_date.gte"] = new Date().toISOString().slice(0, 10);
      params.sort_by = "release_date.asc";
    } else {
      const endpointByCategory: Record<Exclude<MovieCategory, "trending">, string> = {
        popular: "movie/popular",
        "top-rated": "movie/top_rated",
        upcoming: "movie/upcoming",
      };
      endpoint = endpointByCategory[category];
    }

    const [page, genreNames] = await Promise.all([
      request<TmdbMoviePage>(endpoint, params),
      getGenres(),
    ]);

    return {
      page: page.page,
      totalPages: page.total_pages,
      totalResults: page.total_results,
      results: page.results.map((record) => toSummary(record, genreNames)),
    };
  }

  async function searchMovies(query: string, options: MovieQuery): Promise<MoviePage> {
    const params: Record<string, string> = {
      query,
      page: String(options.page),
      language: options.language ?? "en-US",
      include_adult: "false",
    };
    if (options.region) params.region = options.region;

    const [page, genreNames] = await Promise.all([
      request<TmdbSearchPage>("search/movie", params),
      getGenres(),
    ]);

    return {
      page: page.page,
      totalPages: page.total_pages,
      totalResults: page.total_results,
      results: page.results.map((record) => toSummary(record, genreNames)),
    };
  }

  async function getMovieDetails(id: string): Promise<MovieDetail> {
    const record = await request<TmdbMovieDetailsRecord>(`movie/${id}`, {
      language: "en-US",
      append_to_response: "credits,videos,release_dates,watch/providers",
    });
    const genreNames = new Map((record.genres ?? []).map((genre) => [genre.id, genre.name]));
    const summary = toSummary({
      ...record,
      genre_ids: (record.genres ?? []).map((genre) => genre.id),
    }, genreNames);
    const crew = record.credits?.crew ?? [];
    const trailers = (record.videos?.results ?? [])
      .filter((video) => video.site === "YouTube" && video.type === "Trailer")
      .sort((a, b) => Number(b.official === true) - Number(a.official === true));
    const watchProviders = Object.entries(record["watch/providers"]?.results ?? {}).flatMap(
      ([country, providers]) => providers.link
        ? [{
            country,
            link: providers.link,
            flatrate: (providers.flatrate ?? []).map((provider) => provider.provider_name),
            rent: (providers.rent ?? []).map((provider) => provider.provider_name),
            buy: (providers.buy ?? []).map((provider) => provider.provider_name),
          }]
        : [],
    );

    return {
      ...summary,
      runtime: record.runtime ?? null,
      productionCompanies: (record.production_companies ?? []).map((company) => company.name),
      productionCountries: (record.production_countries ?? []).map((country) => ({
        code: country.iso_3166_1,
        name: country.name,
      })),
      spokenLanguages: (record.spoken_languages ?? []).map((language) => ({
        code: language.iso_639_1,
        name: language.english_name || language.name,
      })),
      credits: {
        cast: (record.credits?.cast ?? []).slice(0, 12).map((person) => ({
          id: String(person.id),
          name: person.name,
          character: person.character ?? "",
          profileUrl: person.profile_path ? `${imageRoot}/w185${person.profile_path}` : null,
        })),
        director: crew.find((person) => person.job === "Director")?.name ?? null,
      },
      trailerUrl: trailers[0] ? `https://www.youtube.com/watch?v=${trailers[0].key}` : null,
      releaseDates: (record.release_dates?.results ?? []).flatMap((region) =>
        region.release_dates.flatMap((release) => release.release_date
          ? [{
            country: region.iso_3166_1,
            date: release.release_date,
            type: release.type,
            source: "TMDB" as const,
            sourceUrl: `https://www.themoviedb.org/movie/${record.id}`,
          }]
          : []),
      ),
      watchProviders,
    };
  }

  async function getLanguages(): Promise<TmdbLanguage[]> {
    const languages = await request<TmdbLanguage[]>("configuration/languages");
    return languages
      .filter((language) => language.iso_639_1 && (language.english_name || language.name))
      .sort((a, b) => (a.english_name || a.name).localeCompare(b.english_name || b.name));
  }

  return { listMovies, searchMovies, getMovieDetails, getLanguages };
}
