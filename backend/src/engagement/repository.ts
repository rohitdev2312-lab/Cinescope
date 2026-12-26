export type RatingSummary = {
  average: number | null;
  count: number;
  verifiedCount: number;
  distribution: Record<string, number>;
  myRating: number | null;
};

export type ReviewRecord = {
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
  results: ReviewRecord[];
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

export type UserRatingRecord = {
  movieId: number;
  movieTitle: string;
  posterUrl: string | null;
  value: number;
  verified: boolean;
  updatedAt: string;
};

export type TopRatedRecord = {
  movieId: number;
  movieTitle: string;
  posterUrl: string | null;
  average: number;
  count: number;
  verifiedCount: number;
};

export type EngagementRepository = {
  getRatingSummary(movieId: number, userId?: string): Promise<RatingSummary>;
  setRating(userId: string, movieId: number, value: number): Promise<RatingSummary>;
  removeRating(userId: string, movieId: number): Promise<boolean>;
  listReviews(input: {
    movieId?: number;
    userId?: string;
    currentUserId?: string;
    sort: "latest" | "popular";
    page: number;
  }): Promise<ReviewPage>;
  createReview(userId: string, movieId: number, body: string, spoiler: boolean): Promise<ReviewRecord>;
  updateReview(userId: string, reviewId: string, body: string, spoiler: boolean): Promise<ReviewRecord | null>;
  deleteReview(userId: string, reviewId: string): Promise<boolean>;
  setReviewAction(
    userId: string,
    reviewId: string,
    action: "like" | "helpful",
    active: boolean,
  ): Promise<{ active: boolean; count: number } | null>;
  listComments(reviewId: string, currentUserId?: string): Promise<ReviewComment[] | null>;
  createComment(
    userId: string,
    reviewId: string,
    body: string,
    spoiler: boolean,
  ): Promise<ReviewComment | null>;
  deleteComment(userId: string, reviewId: string, commentId: string): Promise<boolean>;
  listMyRatings(userId: string, page: number): Promise<{
    page: number;
    totalPages: number;
    totalResults: number;
    results: UserRatingRecord[];
  }>;
  listTopRated(page: number): Promise<{
    page: number;
    totalPages: number;
    totalResults: number;
    results: TopRatedRecord[];
  }>;
};

export class MovieNotFoundError extends Error {
  constructor() {
    super("This movie is not available in the CineScope catalog yet.");
    this.name = "MovieNotFoundError";
  }
}
