type ApiError = { error?: { message?: string } };

export type RatingSummary = {
  average: number | null;
  count: number;
  verifiedCount: number;
  distribution: Record<string, number>;
  myRating: number | null;
};

export type Review = {
  id: string;
  movieId: number;
  movieTitle: string;
  posterUrl: string | null;
  userId: string;
  username: string;
  body: string;
  spoiler: boolean;
  likesCount: number;
  helpfulCount: number;
  commentsCount: number;
  likedByMe: boolean;
  helpfulByMe: boolean;
  isOwner: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ReviewPage = {
  page: number;
  totalPages: number;
  totalResults: number;
  results: Review[];
};

export type ReviewComment = {
  id: string;
  userId: string;
  username: string;
  body: string;
  spoiler: boolean;
  isOwner: boolean;
  createdAt: string;
};

export type UserRating = {
  movieId: number;
  movieTitle: string;
  posterUrl: string | null;
  value: number;
  verified: boolean;
  updatedAt: string;
};

export type CommunityTopRatedItem = {
  movieId: number;
  movieTitle: string;
  posterUrl: string | null;
  average: number;
  count: number;
  verifiedCount: number;
};

export type Paged<T> = {
  page: number;
  totalPages: number;
  totalResults: number;
  results: T[];
};

export class EngagementRequestError extends Error {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "EngagementRequestError";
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
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new EngagementRequestError("The community service could not be reached. Check the API and try again.");
  }

  if (!response.ok) {
    let payload: ApiError = {};
    try {
      payload = await response.json() as ApiError;
    } catch {
      throw new EngagementRequestError(`The community service returned an error (${response.status}).`, response.status);
    }
    throw new EngagementRequestError(
      payload.error?.message ?? `The community service returned an error (${response.status}).`,
      response.status,
    );
  }
  if (response.status === 204) return undefined as T;
  try {
    return await response.json() as T;
  } catch {
    throw new EngagementRequestError("The community service returned unreadable data.", response.status);
  }
}

export const engagementApi = {
  getRatingSummary(movieId: string): Promise<RatingSummary> {
    return request(`/movies/${encodeURIComponent(movieId)}/ratings`);
  },
  setRating(movieId: string, value: number): Promise<RatingSummary> {
    return request(`/movies/${encodeURIComponent(movieId)}/ratings`, "PUT", { value });
  },
  deleteRating(movieId: string): Promise<{ removed: boolean; summary: RatingSummary }> {
    return request(`/movies/${encodeURIComponent(movieId)}/ratings`, "DELETE");
  },
  listMovieReviews(movieId: string, sort: "latest" | "popular", page = 1): Promise<ReviewPage> {
    const query = new URLSearchParams({ sort, page: String(page) });
    return request(`/movies/${encodeURIComponent(movieId)}/reviews?${query}`);
  },
  listReviews(sort: "latest" | "popular", page = 1): Promise<ReviewPage> {
    const query = new URLSearchParams({ sort, page: String(page) });
    return request(`/reviews?${query}`);
  },
  listMyReviews(page = 1): Promise<ReviewPage> {
    return request(`/users/me/reviews?page=${page}`);
  },
  listMyRatings(page = 1): Promise<Paged<UserRating>> {
    return request(`/users/me/ratings?page=${page}`);
  },
  listTopRated(page = 1): Promise<Paged<CommunityTopRatedItem>> {
    return request(`/ratings/top?page=${page}`);
  },
  async createReview(movieId: string, body: string, spoiler: boolean): Promise<Review> {
    const response = await request<{ review: Review }>(
      `/movies/${encodeURIComponent(movieId)}/reviews`,
      "POST",
      { body, spoiler },
    );
    return response.review;
  },
  async updateReview(reviewId: string, body: string, spoiler: boolean): Promise<Review> {
    const response = await request<{ review: Review }>(`/reviews/${encodeURIComponent(reviewId)}`, "PATCH", {
      body,
      spoiler,
    });
    return response.review;
  },
  deleteReview(reviewId: string): Promise<void> {
    return request(`/reviews/${encodeURIComponent(reviewId)}`, "DELETE");
  },
  setReviewAction(reviewId: string, action: "like" | "helpful", active: boolean): Promise<{ active: boolean; count: number }> {
    return request(
      `/reviews/${encodeURIComponent(reviewId)}/${action}`,
      active ? "PUT" : "DELETE",
    );
  },
  listComments(reviewId: string): Promise<{ results: ReviewComment[] }> {
    return request(`/reviews/${encodeURIComponent(reviewId)}/comments`);
  },
  async createComment(reviewId: string, body: string, spoiler: boolean): Promise<ReviewComment> {
    const response = await request<{ comment: ReviewComment }>(
      `/reviews/${encodeURIComponent(reviewId)}/comments`,
      "POST",
      { body, spoiler },
    );
    return response.comment;
  },
  deleteComment(reviewId: string, commentId: string): Promise<void> {
    return request(
      `/reviews/${encodeURIComponent(reviewId)}/comments/${encodeURIComponent(commentId)}`,
      "DELETE",
    );
  },
};
