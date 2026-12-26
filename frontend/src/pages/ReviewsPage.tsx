import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import ReviewCard from "../components/ReviewCard";
import { engagementApi, type Review, type ReviewPage as ReviewPageData } from "../services/engagement";

export default function ReviewsPage() {
  const [sort, setSort] = useState<"latest" | "popular">("latest");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<ReviewPageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    engagementApi.listReviews(sort, page).then((response) => {
      if (active) setResult(response);
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : "Community reviews could not be loaded.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [sort, page, attempt]);

  function updateReview(updated: Review) {
    setResult((current) => current
      ? { ...current, results: current.results.map((item) => item.id === updated.id ? updated : item) }
      : current);
  }

  function removeReview(reviewId: string) {
    setResult((current) => current
      ? { ...current, totalResults: Math.max(0, current.totalResults - 1), results: current.results.filter((item) => item.id !== reviewId) }
      : current);
  }

  return (
    <div className="page-width reviews-page">
      <header className="page-heading">
        <div>
          <span className="eyebrow">THE CONVERSATION</span>
          <h1>Reviews</h1>
          <p>Thoughtful takes from people who love film.</p>
        </div>
        {result && <span className="result-count">{result.totalResults.toLocaleString()} community reviews</span>}
      </header>

      <div className="reviews-toolbar">
        <div>
          <span className="eyebrow">FROM THE COMMUNITY</span>
          <h2>{sort === "latest" ? "Latest reviews" : "Popular reviews"}</h2>
        </div>
        <div className="review-sort" role="group" aria-label="Sort reviews">
          <button className={sort === "latest" ? "selected" : ""} onClick={() => { setPage(1); setSort("latest"); }} aria-pressed={sort === "latest"}>
            <ArrowDown size={13} /> Latest
          </button>
          <button className={sort === "popular" ? "selected" : ""} onClick={() => { setPage(1); setSort("popular"); }} aria-pressed={sort === "popular"}>
            <ArrowUp size={13} /> Popular
          </button>
        </div>
      </div>

      {loading ? (
        <div className="review-loading" aria-busy="true">Loading reviews…</div>
      ) : error ? (
        <div className="empty-state collection-state" role="alert">
          <h2>We couldn’t load reviews.</h2>
          <p>{error}</p>
          <button className="button button-outline" onClick={() => setAttempt((value) => value + 1)}>Try again</button>
        </div>
      ) : result?.results.length ? (
        <>
          <div className="reviews-feed">
            {result.results.map((review) => (
              <ReviewCard key={review.id} review={review} onUpdate={updateReview} onDelete={removeReview} />
            ))}
          </div>
          {result.totalPages > 1 && (
            <nav className="review-pagination" aria-label="Review pages">
              <button className="button button-outline" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button>
              <span>Page {page} of {result.totalPages}</span>
              <button className="button button-outline" disabled={page >= result.totalPages} onClick={() => setPage((value) => value + 1)}>Next</button>
            </nav>
          )}
        </>
      ) : (
        <div className="review-empty"><h4>No reviews yet</h4><p>Visit a movie page and start the conversation.</p></div>
      )}
    </div>
  );
}
