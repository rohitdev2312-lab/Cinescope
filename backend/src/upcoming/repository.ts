export type UpcomingMovieRecord = {
  id: number;
  title: string;
  overview: string;
  releaseDate: string | null;
  originalLanguage: string;
  genres: string[];
  posterUrl: string | null;
  backdropUrl: string | null;
  popularity: number;
};

export type UpcomingPage = {
  page: number;
  totalPages: number;
  totalResults: number;
  results: UpcomingMovieRecord[];
};

export type ExpectationInput = {
  expectedRating: number;
  excitementScore: number;
  prediction: "hit" | "average" | "flop";
};

export type ExpectationSummary = {
  expectedRating: number | null;
  excitementScore: number | null;
  count: number;
  predictions: Record<"hit" | "average" | "flop", number>;
  actualRating: number | null;
  actualVoteCount: number;
  myExpectation: ExpectationInput | null;
};

export type ExpectationLeaderboardRecord = {
  movieId: number;
  title: string;
  posterUrl: string | null;
  releaseDate: string | null;
  expectedRating: number;
  excitementScore: number;
  count: number;
  prediction: "hit" | "average" | "flop";
};

export type ReleaseReminderRecord = {
  movieId: number;
  title: string;
  posterUrl: string | null;
  releaseDate: string;
  releaseDateSource: "TMDB" | "official";
  releaseDateSourceUrl: string;
  leadDays: number;
  remindAt: string;
  enabled: boolean;
};

export type UpcomingRepository = {
  listRecentlyAdded(input: {
    page: number;
    region?: string;
    originalLanguage?: string;
  }): Promise<UpcomingPage>;
  getExpectationSummary(movieId: number, userId?: string): Promise<ExpectationSummary>;
  setExpectation(userId: string, movieId: number, input: ExpectationInput): Promise<ExpectationSummary>;
  removeExpectation(userId: string, movieId: number): Promise<boolean>;
  listMyExpectations(userId: string): Promise<Array<{
    movieId: number;
    title: string;
    posterUrl: string | null;
    releaseDate: string | null;
    expectedRating: number;
    excitementScore: number;
    prediction: "hit" | "average" | "flop";
  }>>;
  listExpectationLeaderboard(sort: "anticipated" | "expected-rating"): Promise<ExpectationLeaderboardRecord[]>;
  listMyReminders(userId: string): Promise<ReleaseReminderRecord[]>;
  setReminder(userId: string, movieId: number, leadDays: number, region?: string): Promise<ReleaseReminderRecord>;
  removeReminder(userId: string, movieId: number): Promise<boolean>;
};

export class UpcomingMovieNotFoundError extends Error {
  constructor() {
    super("This movie is not available in the CineScope catalog yet.");
    this.name = "UpcomingMovieNotFoundError";
  }
}

export class ReleaseDateUnavailableError extends Error {
  constructor() {
    super("A confirmed release date is not available for this movie.");
    this.name = "ReleaseDateUnavailableError";
  }
}

export class ReminderDatePassedError extends Error {
  constructor() {
    super("A reminder cannot be set for a release date that has already passed.");
    this.name = "ReminderDatePassedError";
  }
}

export class ExpectationClosedError extends Error {
  constructor() {
    super("Community expectations are closed after a movie's release date.");
    this.name = "ExpectationClosedError";
  }
}
