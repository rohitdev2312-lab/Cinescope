import { useEffect, useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, LoaderCircle, Star } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import ReviewCard from "./ReviewCard";
import { engagementApi, type RatingSummary, type Review, type ReviewPage } from "../services/engagement";

type Props = { movieId: string };

const emptySummary: RatingSummary = {
  average: null,
  count: 0,
  verifiedCount: 0,
  distribution: Object.fromEntries(Array.from({ length: 10 }, (_, index) => [String(index + 1), 0])),
  myRating: null,
};

export default function MovieCommunitySection({ movieId }: Props) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [summary, setSummary] = useState(emptySummary);
  const [reviews, setReviews] = useState<ReviewPage | null>(null);
  const [sort, setSort] = useState<"latest" | "popular">("latest");
  const [selectedRating, setSelectedRating] = useState("");
  const [reviewBody, setReviewBody] = useState("");
  const [reviewSpoiler, setReviewSpoiler] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    Promise.all([
      engagementApi.getRatingSummary(movieId),
      engagementApi.listMovieReviews(movieId, sort),
    ]).then(([ratingSummary, reviewPage]) => {
      if (!active) return;
      setSummary(ratingSummary);
      setSelectedRating(String(ratingSummary.myRating ?? ""));
      setReviews(reviewPage);
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : "Community ratings and reviews could not be loaded.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [movieId, sort]);

  async function submitRating(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) {
      navigate("/login");
      return;
    }
    if (!selectedRating) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const updated = await engagementApi.setRating(movieId, Number(selectedRating));
      setSummary(updated);
      setMessage("Your CineScope rating has been saved.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your rating could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteRating() {
    if (!user) {
      navigate("/login");
      return;
    }
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const result = await engagementApi.deleteRating(movieId);
      setSummary(result.summary);
      setSelectedRating("");
      setMessage("Your rating has been removed.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your rating could not be removed.");
    } finally {
      setSaving(false);
    }
  }

  async function submitReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) {
      navigate("/login");
      return;
    }
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const created = await engagementApi.createReview(movieId, reviewBody, reviewSpoiler);
      setReviews((current) => current ? {
        ...current,
        totalResults: current.totalResults + 1,
        results: [created, ...current.results.filter((item) => item.id !== created.id)].slice(0, 20),
      } : current);
      setReviewBody("");
      setReviewSpoiler(false);
      setMessage("Your review has been published.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your review could not be published.");
    } finally {
      setSaving(false);
    }
  }

  async function loadReviewPage(page: number) {
    setError("");
    try {
      setReviews(await engagementApi.listMovieReviews(movieId, sort, page));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The next review page could not be loaded.");
    }
  }

  function updateReview(updated: Review) {
    setReviews((current) => current
      ? { ...current, results: current.results.map((item) => item.id === updated.id ? updated : item) }
      : current);
  }

  function removeReview(reviewId: string) {
    setReviews((current) => current
      ? { ...current, totalResults: Math.max(0, current.totalResults - 1), results: current.results.filter((item) => item.id !== reviewId) }
      : current);
  }

  return (
    <section className="movie-community" aria-labelledby="community-heading">
      <div className="section-heading community-section-heading">
        <div>
          <span className="eyebrow">YOUR VOICE MATTERS</span>
          <h2 id="community-heading">CineScope community</h2>
        </div>
      </div>

      <div className="community-rating-layout">
        <div className="community-rating-card">
          <span className="eyebrow">COMMUNITY SCORE</span>
          <div className="community-average">
            <Star size={24} fill="currentColor" />
            <strong>{summary.average === null ? "—" : summary.average.toFixed(1)}</strong>
            <small>/ 10</small>
          </div>
          <p>{summary.count.toLocaleString()} {summary.count === 1 ? "rating" : "ratings"}</p>
          <p className="verified-caption">{summary.verifiedCount.toLocaleString()} verified ratings</p>
        </div>

        <div className="rating-distribution" aria-label="Rating distribution">
          {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((value) => {
            const count = summary.distribution[String(value)] ?? 0;
            const width = summary.count ? Math.round((count / summary.count) * 100) : 0;
            return (
              <div className="rating-distribution-row" key={value}>
                <span>{value}</span>
                <div className="rating-distribution-track"><i style={{ width: `${width}%` }} /></div>
                <small>{count}</small>
              </div>
            );
          })}
        </div>

        <div className="your-rating-card">
          <span className="eyebrow">YOUR RATING</span>
          {user ? (
            <form onSubmit={submitRating}>
              <label htmlFor={`rating-${movieId}`}>Rate this movie from 1 to 10</label>
              <select id={`rating-${movieId}`} value={selectedRating} onChange={(event) => setSelectedRating(event.target.value)}>
                <option value="">Choose a score</option>
                {Array.from({ length: 10 }, (_, index) => index + 1).map((value) => (
                  <option value={value} key={value}>{value} / 10</option>
                ))}
              </select>
              <button className="button button-primary" type="submit" disabled={saving || !selectedRating}>
                {saving ? <LoaderCircle className="engagement-spinner" size={15} /> : <Star size={15} />}
                {summary.myRating === null ? "Rate movie" : "Update rating"}
              </button>
              {summary.myRating !== null && (
                <button className="rating-remove" type="button" onClick={deleteRating} disabled={saving}>Remove my rating</button>
              )}
            </form>
          ) : (
            <p className="community-signin">Sign in to add or update your rating. <Link to="/login">Sign in</Link></p>
          )}
        </div>
      </div>

      <div className="movie-review-area">
        <div className="review-area-heading">
          <div>
            <span className="eyebrow">COMMUNITY REVIEWS</span>
            <h3>What people are saying</h3>
          </div>
          <div className="review-sort" role="group" aria-label="Sort reviews">
            <button className={sort === "latest" ? "selected" : ""} onClick={() => setSort("latest")} aria-pressed={sort === "latest"}>
              <ArrowDown size={13} /> Latest
            </button>
            <button className={sort === "popular" ? "selected" : ""} onClick={() => setSort("popular")} aria-pressed={sort === "popular"}>
              <ArrowUp size={13} /> Popular
            </button>
          </div>
        </div>

        {user ? (
          <form className="write-review-card" onSubmit={submitReview}>
            <label htmlFor={`review-${movieId}`}>Write a review</label>
            <textarea
              id={`review-${movieId}`}
              required
              minLength={1}
              maxLength={10_000}
              value={reviewBody}
              onChange={(event) => setReviewBody(event.target.value)}
              placeholder="What stayed with you after the credits?"
            />
            <div className="write-review-actions">
              <label className="review-check"><input type="checkbox" checked={reviewSpoiler} onChange={(event) => setReviewSpoiler(event.target.checked)} /> Contains spoilers</label>
              <span>{reviewBody.length.toLocaleString()} / 10,000</span>
              <button className="button button-primary" type="submit" disabled={saving || !reviewBody.trim()}>
                {saving ? "Publishing…" : "Publish review"}
              </button>
            </div>
          </form>
        ) : (
          <div className="review-compose-signin">Want to share your take? <Link to="/login">Sign in to write a review</Link></div>
        )}

        {error && <p className="engagement-error" role="alert">{error}</p>}
        {message && <p className="engagement-success" role="status">{message}</p>}
        {loading ? <div className="review-loading" aria-busy="true">Loading community activity…</div> : null}
        {!loading && !error && reviews?.results.length === 0 && (
          <div className="review-empty"><h4>No reviews yet</h4><p>Be the first to share your perspective.</p></div>
        )}
        {!loading && reviews?.results.map((review) => (
          <ReviewCard key={review.id} review={review} onUpdate={updateReview} onDelete={removeReview} />
        ))}
        {reviews && reviews.totalPages > 1 && (
          <div className="review-pagination">
            <button className="button button-outline" disabled={reviews.page <= 1} onClick={async () => {
              await loadReviewPage(reviews.page - 1);
            }}>Previous</button>
            <span>Page {reviews.page} of {reviews.totalPages}</span>
            <button className="button button-outline" disabled={reviews.page >= reviews.totalPages} onClick={async () => {
              await loadReviewPage(reviews.page + 1);
            }}>Next</button>
          </div>
        )}
      </div>
    </section>
  );
}
