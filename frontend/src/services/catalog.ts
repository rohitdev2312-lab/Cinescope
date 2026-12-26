import { languages, movies, type Movie } from "../data/movies";

export type CatalogKind = "trending" | "popular" | "top-rated" | "upcoming" | "search";

export type MovieDetails = Movie & {
  runtime: number | null;
  productionCompanies: string[];
  productionCountries: Array<{ code: string; name: string }>;
  spokenLanguages: Array<{ code: string; name: string }>;
  credits: {
    cast: Array<{ id: string; name: string; character: string; profileUrl: string | null }>;
    director: string | null;
  };
  trailerUrl: string | null;
  releaseDates: Array<{
    country: string;
    date: string;
    type: number;
    source: "TMDB" | "official";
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

type CatalogPage = {
  page: number;
  totalPages: number;
  totalResults: number;
  results: Movie[];
};

type ApiMovie = {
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

type ApiPage = Omit<CatalogPage, "results"> & { results: ApiMovie[] };
type ApiErrorPayload = { error?: { code?: string; message?: string } };

const sourceValue = import.meta.env.VITE_CATALOG_SOURCE ?? "preview";
if (sourceValue !== "preview" && sourceValue !== "tmdb") {
  throw new Error("VITE_CATALOG_SOURCE must be either 'preview' or 'tmdb'.");
}

export const catalogSource = sourceValue;
export const isLiveCatalog = sourceValue === "tmdb";
const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? "/api").replace(/\/$/, "");
export const movieRegion = (import.meta.env.VITE_MOVIE_REGION ?? "").toUpperCase();

export class CatalogRequestError extends Error {
  readonly status?: number;
  readonly code?: string;

  constructor(message: string, status?: number, code?: string) {
    super(message);
    this.name = "CatalogRequestError";
    this.status = status;
    this.code = code;
  }
}

function languageLabel(code: string): string {
  if (!code) return "Language unavailable";
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}

function toMovie(item: ApiMovie): Movie {
  return {
    id: item.id,
    title: item.title,
    originalTitle: item.originalTitle,
    descriptor: item.overview,
    language: languageLabel(item.originalLanguage),
    genres: item.genres,
    rating: item.tmdbVoteAverage,
    tmdbVoteCount: item.tmdbVoteCount,
    posterUrl: item.posterUrl,
    backdropUrl: item.backdropUrl,
    releaseDate: item.releaseDate,
    tone: "poster-blue",
    source: "TMDB",
  };
}

async function requestJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}${path}`, {
      headers: { Accept: "application/json" },
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new CatalogRequestError("The movie service could not be reached. Check the API server and try again.");
  }

  if (!response.ok) {
    let payload: ApiErrorPayload = {};
    try {
      payload = (await response.json()) as ApiErrorPayload;
    } catch {
      throw new CatalogRequestError(
        `The movie service returned an unreadable error (${response.status}).`,
        response.status,
      );
    }
    throw new CatalogRequestError(
      payload.error?.message ?? `The movie service returned an error (${response.status}).`,
      response.status,
      payload.error?.code,
    );
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw new CatalogRequestError("The movie service returned data that could not be read.", response.status);
  }
}

function previewPage(kind: CatalogKind, query: string): CatalogPage {
  const normalizedQuery = query.trim().toLowerCase();
  const results = [...movies].filter((movie) =>
    !normalizedQuery
      || `${movie.title} ${movie.originalTitle} ${movie.descriptor} ${movie.language}`
        .toLowerCase()
        .includes(normalizedQuery),
  );
  if (kind === "top-rated") results.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
  if (kind === "upcoming") results.reverse();
  return { page: 1, totalPages: 1, totalResults: results.length, results };
}

function queryString(params: Record<string, string | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) search.set(key, value);
  const result = search.toString();
  return result ? `?${result}` : "";
}

export const catalog = {
  async list(
    kind: Exclude<CatalogKind, "search">,
    pageNumber = 1,
    signal?: AbortSignal,
    filters: { region?: string; originalLanguage?: string } = {},
  ): Promise<CatalogPage> {
    if (!isLiveCatalog) return previewPage(kind, "");

    const region = filters.region ?? (movieRegion || undefined);
    const endpoint = kind === "top-rated" ? "top-rated" : kind;
    const params = queryString({
      page: String(pageNumber),
      region,
      original_language: kind === "upcoming" ? filters.originalLanguage : undefined,
    });
    const page = await requestJson<ApiPage>(`/movies/${endpoint}${params}`, signal);
    return { ...page, results: page.results.map(toMovie) };
  },

  async search(query: string, pageNumber = 1, signal?: AbortSignal): Promise<CatalogPage> {
    if (!isLiveCatalog) return previewPage("search", query);
    const params = queryString({
      q: query.trim(),
      page: String(pageNumber),
      region: movieRegion || undefined,
    });
    const page = await requestJson<ApiPage>(`/movies/search${params}`, signal);
    return { ...page, results: page.results.map(toMovie) };
  },

  async details(id: string, signal?: AbortSignal): Promise<MovieDetails> {
    if (!isLiveCatalog) {
      throw new CatalogRequestError("Detailed source-backed movie data is available in TMDB mode.");
    }
    const response = await requestJson<{ movie: ApiMovie & Omit<MovieDetails, keyof Movie> }>(
      `/movies/${encodeURIComponent(id)}`,
      signal,
    );
    return { ...toMovie(response.movie), ...response.movie };
  },

  async getLanguages(signal?: AbortSignal): Promise<string[]> {
    if (!isLiveCatalog) return languages;
    const response = await requestJson<{ results: Array<{ english_name: string; name: string }> }>(
      "/languages",
      signal,
    );
    const allLanguages = [...languages, ...response.results.map((item) => item.english_name || item.name)];
    return [...new Map(allLanguages.map((item) => [item.toLocaleLowerCase(), item])).values()];
  },
};
