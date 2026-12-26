import cors from "cors";
import express, { type ErrorRequestHandler, type RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { z } from "zod";
import { createAuthRouter, type AuthRouterOptions } from "./auth/router.ts";
import { createPasswordResetMailerFromEnv } from "./auth/mailer.ts";
import { createEngagementRouter, type EngagementRouterOptions } from "./engagement/router.ts";
import { MovieNotFoundError } from "./engagement/repository.ts";
import {
  createTmdbCatalog,
  TmdbNotConfiguredError,
  TmdbUpstreamError,
  type MovieCatalog,
  type MovieCategory,
} from "./tmdb.ts";
import {
  DatabaseUnavailableError,
  getDatabaseStatus,
} from "./database/connection.ts";
import type { MovieRepository } from "./database/movieRepository.ts";
import { createUpcomingRouter, type UpcomingRouterOptions } from "./upcoming/router.ts";
import {
  ReminderDatePassedError,
  ReleaseDateUnavailableError,
  ExpectationClosedError,
  UpcomingMovieNotFoundError,
} from "./upcoming/repository.ts";
import { createChatbotRouter, type ChatbotRouterOptions } from "./chatbot/router.ts";
import { createCommunityRouter, type CommunityRouterOptions } from "./community/router.ts";

const pageSchema = z.coerce.number().int().min(1).max(500).default(1);
const languageSchema = z.string().regex(/^[a-z]{2}(?:-[A-Z]{2})?$/).optional();
const regionSchema = z.string().regex(/^[A-Z]{2}$/).optional();
const listQuerySchema = z.object({
  page: pageSchema,
  language: languageSchema,
  region: regionSchema,
  original_language: z.string().regex(/^[a-z]{2}$/).optional(),
  time_window: z.enum(["day", "week"]).default("week"),
});
const searchQuerySchema = z.object({
  q: z.string().trim().min(1).max(120),
  page: pageSchema,
  language: languageSchema,
  region: regionSchema,
});
const movieIdSchema = z.string().regex(/^[1-9]\d{0,8}$/);

type AppOptions = {
  catalog?: MovieCatalog;
  tmdbAccessToken?: string;
  corsOrigins?: string[];
  movieRepository?: MovieRepository;
  auth?: AuthRouterOptions;
  engagement?: EngagementRouterOptions;
  upcoming?: UpcomingRouterOptions;
  chatbot?: ChatbotRouterOptions;
  community?: CommunityRouterOptions;
};

class DisallowedOriginError extends Error {
  constructor() {
    super("Origin is not allowed by CORS.");
    this.name = "DisallowedOriginError";
  }
}

function parseQuery<T extends z.ZodType>(schema: T, query: unknown): z.infer<T> {
  return schema.parse(query);
}

function isMalformedJson(error: unknown): boolean {
  return typeof error === "object" && error !== null && "type" in error
    && error.type === "entity.parse.failed";
}

function movieListHandler(
  catalog: MovieCatalog,
  category: MovieCategory,
  movieRepository?: MovieRepository,
): RequestHandler {
  return async (request, response) => {
    const query = parseQuery(listQuerySchema, request.query);
    const page = await catalog.listMovies(category, {
      page: query.page,
      language: query.language,
      region: query.region,
      originalLanguage: query.original_language,
      timeWindow: query.time_window,
    });
    await movieRepository?.saveSummaries(page.results);
    response.json({
      ...page,
      source: "TMDB",
      attribution: "This product uses the TMDB API but is not endorsed or certified by TMDB.",
    });
  };
}

const errorHandler: ErrorRequestHandler = (error: unknown, _request, response, next) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  if (error instanceof z.ZodError) {
    response.status(400).json({
      error: {
        code: "INVALID_REQUEST",
        message: "One or more request fields are invalid.",
        details: error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      },
    });
    return;
  }

  if (isMalformedJson(error)) {
    response.status(400).json({
      error: { code: "INVALID_JSON", message: "Request body must contain valid JSON." },
    });
    return;
  }

  if (error instanceof DisallowedOriginError) {
    response.status(403).json({
      error: { code: "ORIGIN_NOT_ALLOWED", message: "This origin is not allowed to use the movie API." },
    });
    return;
  }

  if (error instanceof DatabaseUnavailableError) {
    response.status(503).json({
      error: { code: "DATABASE_UNAVAILABLE", message: error.message },
    });
    return;
  }

  if (error instanceof MovieNotFoundError) {
    response.status(404).json({
      error: { code: "MOVIE_NOT_FOUND", message: error.message },
    });
    return;
  }

  if (error instanceof UpcomingMovieNotFoundError) {
    response.status(404).json({
      error: { code: "MOVIE_NOT_FOUND", message: error.message },
    });
    return;
  }

  if (error instanceof ReleaseDateUnavailableError) {
    response.status(409).json({
      error: { code: "RELEASE_DATE_UNAVAILABLE", message: error.message },
    });
    return;
  }

  if (error instanceof ReminderDatePassedError) {
    response.status(400).json({
      error: { code: "REMINDER_DATE_PASSED", message: error.message },
    });
    return;
  }

  if (error instanceof ExpectationClosedError) {
    response.status(409).json({
      error: { code: "EXPECTATIONS_CLOSED", message: error.message },
    });
    return;
  }

  if (error instanceof TmdbNotConfiguredError) {
    response.status(503).json({
      error: { code: "TMDB_NOT_CONFIGURED", message: error.message },
    });
    return;
  }

  if (error instanceof TmdbUpstreamError) {
    if (error.upstreamStatus === 404) {
      response.status(404).json({
        error: { code: "MOVIE_NOT_FOUND", message: "TMDB has no movie record for that id." },
      });
      return;
    }
    response.status(502).json({
      error: {
        code: "TMDB_UNAVAILABLE",
        message: error.message,
        upstreamStatus: error.upstreamStatus,
      },
    });
    return;
  }

  console.error("Unhandled movie API error", error);
  response.status(500).json({
    error: { code: "INTERNAL_ERROR", message: "The movie service could not complete the request." },
  });
};

export function createApp(options: AppOptions = {}) {
  const app = express();
  const accessToken = options.tmdbAccessToken ?? process.env.TMDB_ACCESS_TOKEN;
  const catalog = options.catalog ?? createTmdbCatalog(accessToken);
  const movieRepository = options.movieRepository;
  const allowedOrigins = options.corsOrigins
    ?? (process.env.CORS_ORIGINS ?? "http://localhost:5173").split(",").map((origin) => origin.trim());

  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new DisallowedOriginError());
    },
    credentials: true,
  }));
  app.use((request, _response, next) => {
    if (!["POST", "PUT", "PATCH", "DELETE"].includes(request.method)) {
      next();
      return;
    }

    const origin = request.headers.origin;
    if (origin) {
      if (allowedOrigins.includes(origin)) {
        next();
        return;
      }
      next(new DisallowedOriginError());
      return;
    }

    const referer = request.headers.referer;
    if (referer) {
      try {
        const refererOrigin = new URL(referer).origin;
        if (allowedOrigins.includes(refererOrigin)) {
          next();
          return;
        }
      } catch {
        next(new DisallowedOriginError());
        return;
      }
      next(new DisallowedOriginError());
      return;
    }

    next();
  });
  app.use(rateLimit({
    windowMs: 60_000,
    limit: 90,
    standardHeaders: "draft-8",
    legacyHeaders: false,
  }));
  app.use(express.json({ limit: "16kb" }));

  app.get("/api/health", (_request, response) => {
    response.json({
      status: "ok",
      ready: Boolean(accessToken) || getDatabaseStatus() === "connected",
      tmdbConfigured: Boolean(accessToken),
      database: { status: getDatabaseStatus() },
    });
  });

  const authOptions = options.auth ?? {
    jwtSecret: process.env.JWT_SECRET,
    frontendUrl: process.env.FRONTEND_URL,
    mailer: createPasswordResetMailerFromEnv(),
  };
  app.use("/api/auth", (request, response, next) => {
    if (!options.auth?.repository && getDatabaseStatus() !== "connected") {
      response.status(503).json({
        error: {
          code: "DATABASE_UNAVAILABLE",
          message: "MongoDB must be configured and connected to use authentication.",
        },
      });
      return;
    }
    next();
  }, createAuthRouter(authOptions));

  app.get("/api/languages", async (_request, response) => {
    response.json({ results: await catalog.getLanguages(), source: "TMDB" });
  });

  app.get("/api/movies", movieListHandler(catalog, "popular", movieRepository));

  app.get("/api/movies/search", async (request, response) => {
    const query = parseQuery(searchQuerySchema, request.query);
    const page = await catalog.searchMovies(query.q, {
      page: query.page,
      language: query.language,
      region: query.region,
    });
    await movieRepository?.saveSummaries(page.results);
    response.json({
      ...page,
      source: "TMDB",
      attribution: "This product uses the TMDB API but is not endorsed or certified by TMDB.",
    });
  });

  const categories: MovieCategory[] = ["trending", "popular", "top-rated", "upcoming"];
  for (const category of categories) {
    app.get(`/api/movies/${category}`, movieListHandler(catalog, category, movieRepository));
  }

  app.get("/api/upcoming", movieListHandler(catalog, "upcoming", movieRepository));

  app.get("/api/movies/:id", async (request, response) => {
    const id = movieIdSchema.parse(request.params.id);
    const movie = await catalog.getMovieDetails(id);
    await movieRepository?.saveDetails(movie);
    response.json({
      movie,
      source: "TMDB",
      attribution: "This product uses the TMDB API but is not endorsed or certified by TMDB.",
    });
  });

  const engagementOptions = options.engagement ?? {
    authRepository: options.auth?.repository,
    jwtSecret: options.auth?.jwtSecret ?? process.env.JWT_SECRET,
  };
  app.use("/api", createEngagementRouter(engagementOptions));
  const upcomingOptions = options.upcoming ?? {
    authRepository: options.auth?.repository,
    jwtSecret: options.auth?.jwtSecret ?? process.env.JWT_SECRET,
  };
  app.use("/api", createUpcomingRouter(upcomingOptions));
  const chatbotOptions = options.chatbot ?? {
    catalog,
    authRepository: options.auth?.repository,
    jwtSecret: options.auth?.jwtSecret ?? process.env.JWT_SECRET,
  };
  app.use("/api", createChatbotRouter(chatbotOptions));
  const communityOptions = options.community ?? {
    authRepository: options.auth?.repository,
    jwtSecret: options.auth?.jwtSecret ?? process.env.JWT_SECRET,
  };
  app.use("/api", createCommunityRouter(communityOptions));

  app.use("/api", (_request, response) => {
    response.status(404).json({
      error: { code: "ROUTE_NOT_FOUND", message: "No movie API endpoint exists at this path." },
    });
  });

  app.use(errorHandler);
  return app;
}
