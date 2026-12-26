import { LogOut, UserRound } from "lucide-react";
import { Star } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import ReviewCard from "../components/ReviewCard";
import { engagementApi, type Review, type ReviewPage, type UserRating } from "../services/engagement";

export default function ProfilePage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reviews, setReviews] = useState<ReviewPage | null>(null);
  const [ratings, setRatings] = useState<UserRating[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([engagementApi.listMyReviews(), engagementApi.listMyRatings()])
      .then(([reviewPage, ratingPage]) => {
        if (!active) return;
        setReviews(reviewPage);
        setRatings(ratingPage.results);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Your account history could not be loaded.");
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });
    return () => { active = false; };
  }, []);

  async function logout() {
    setBusy(true);
    setError("");
    try {
      await signOut();
      navigate("/", { replace: true });
    } catch (logoutError) {
      setError(logoutError instanceof Error ? logoutError.message : "Could not sign out. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!user) return null;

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
    <div className="page-width profile-page">
      <div className="profile-card">
        <div className="profile-avatar"><UserRound size={30} /></div>
        <span className="eyebrow">YOUR CINE SCOPE</span>
        <h1>{user.username}</h1>
        <p>{user.email}</p>
        <span className="profile-role">{user.role === "admin" ? "Administrator" : "CineScope member"}</span>
        {user.role === "admin" && <Link className="button button-outline" to="/admin">Open admin dashboard</Link>}
        <button className="button button-outline" onClick={logout} disabled={busy}>
          <LogOut size={15} /> {busy ? "Signing out…" : "Sign out"}
        </button>
      </div>
      <div className="profile-history">
        <section className="profile-history-section">
          <div className="profile-history-heading">
            <div><span className="eyebrow">YOUR RATINGS</span><h2>Films you’ve rated</h2></div>
            <span>{ratings.length}</span>
          </div>
          {historyLoading ? <p className="review-muted">Loading your history…</p> : ratings.length ? (
            <div className="profile-ratings-list">
              {ratings.map((rating) => (
                <Link className="profile-rating-item" to={`/movie/${rating.movieId}`} key={rating.movieId}>
                  {rating.posterUrl
                    ? <img src={rating.posterUrl} alt="" loading="lazy" />
                    : <span className="profile-rating-poster"><Star size={16} /></span>}
                  <span><strong>{rating.movieTitle}</strong><small>{rating.verified ? "Verified · " : ""}Rated</small></span>
                  <b><Star size={13} fill="currentColor" /> {rating.value}/10</b>
                </Link>
              ))}
            </div>
          ) : !error && <p className="review-muted">Your ratings will appear here.</p>}
        </section>
        <section className="profile-history-section">
          <div className="profile-history-heading">
            <div><span className="eyebrow">YOUR WRITING</span><h2>Your reviews</h2></div>
            <span>{reviews?.totalResults ?? 0}</span>
          </div>
          {historyLoading ? <p className="review-muted">Loading your reviews…</p> : reviews?.results.length ? (
            <div className="reviews-feed">
              {reviews.results.map((review) => (
                <ReviewCard key={review.id} review={review} onUpdate={updateReview} onDelete={removeReview} />
              ))}
            </div>
          ) : !error && <p className="review-muted">Your reviews will appear here.</p>}
          {error && <p className="auth-alert auth-alert-error" role="alert">{error}</p>}
        </section>
      </div>
    </div>
  );
}
