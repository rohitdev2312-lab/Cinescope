type ApiError = { error?: { message?: string } };

export type Expectation = {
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
  myExpectation: Expectation | null;
};

export type ExpectationLeaderboardItem = {
  movieId: number;
  title: string;
  posterUrl: string | null;
  releaseDate: string | null;
  expectedRating: number;
  excitementScore: number;
  count: number;
  prediction: "hit" | "average" | "flop";
};

export type ReleaseReminder = {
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

export type RecentlyAddedMovie = {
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

export type MyExpectation = {
  movieId: number;
  title: string;
  posterUrl: string | null;
  releaseDate: string | null;
  expectedRating: number;
  excitementScore: number;
  prediction: "hit" | "average" | "flop";
};

export class UpcomingRequestError extends Error {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "UpcomingRequestError";
    this.status = status;
  }
}

async function request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      credentials: "include",
      headers: {
        Accept: "application/json",
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new UpcomingRequestError("Upcoming release services could not be reached. Check the API and try again.");
  }

  if (!response.ok) {
    let payload: ApiError = {};
    try {
      payload = await response.json() as ApiError;
    } catch {
      throw new UpcomingRequestError(`The release service returned an error (${response.status}).`, response.status);
    }
    throw new UpcomingRequestError(
      payload.error?.message ?? `The release service returned an error (${response.status}).`,
      response.status,
    );
  }
  try {
    return await response.json() as T;
  } catch {
    throw new UpcomingRequestError("The release service returned unreadable data.", response.status);
  }
}

export const upcomingApi = {
  getExpectationSummary(movieId: string): Promise<ExpectationSummary> {
    return request(`/movies/${encodeURIComponent(movieId)}/expectations`);
  },
  saveExpectation(movieId: string, input: Expectation): Promise<ExpectationSummary> {
    return request(`/movies/${encodeURIComponent(movieId)}/expectations`, "PUT", input);
  },
  deleteExpectation(movieId: string): Promise<{ removed: boolean }> {
    return request(`/movies/${encodeURIComponent(movieId)}/expectations`, "DELETE");
  },
  listMyExpectations(): Promise<{ results: MyExpectation[] }> {
    return request("/users/me/expectations");
  },
  listRecentlyAdded(input: { region?: string; originalLanguage?: string } = {}): Promise<{
    results: RecentlyAddedMovie[];
  }> {
    const query = new URLSearchParams();
    if (input.region) query.set("region", input.region);
    if (input.originalLanguage) query.set("original_language", input.originalLanguage);
    const suffix = query.size ? `?${query}` : "";
    return request(`/upcoming/recently-added${suffix}`);
  },
  getLeaderboard(sort: "anticipated" | "expected-rating"): Promise<{ results: ExpectationLeaderboardItem[] }> {
    return request(`/expectations/leaderboard?sort=${sort}`);
  },
  listMyReminders(): Promise<{ results: ReleaseReminder[] }> {
    return request("/users/me/reminders");
  },
  setReminder(movieId: string, leadDays: number, region?: string): Promise<{ reminder: ReleaseReminder }> {
    return request(`/movies/${encodeURIComponent(movieId)}/reminder`, "PUT", { leadDays, region });
  },
  deleteReminder(movieId: string): Promise<{ removed: boolean }> {
    return request(`/movies/${encodeURIComponent(movieId)}/reminder`, "DELETE");
  },
};
