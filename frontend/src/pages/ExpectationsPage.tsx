import { useEffect, useState } from "react";
import { ArrowUpRight, CalendarDays, Flame, Star } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { upcomingApi, type ExpectationLeaderboardItem, type MyExpectation } from "../services/upcoming";

function releaseDate(value: string | null): string {
  if (!value) return "Release date unavailable";
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.valueOf())
    ? "Release date unavailable"
    : new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(date);
}

export default function ExpectationsPage() {
  const { user } = useAuth();
  const [sort, setSort] = useState<"anticipated" | "expected-rating">("anticipated");
  const [items, setItems] = useState<ExpectationLeaderboardItem[]>([]);
  const [myItems, setMyItems] = useState<MyExpectation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const leaderboard = upcomingApi.getLeaderboard(sort);
    const personal = user ? upcomingApi.listMyExpectations() : Promise.resolve({ results: [] });
    Promise.all([leaderboard, personal])
      .then(([leaderboardResult, personalResult]) => {
        if (!active) return;
        setItems(leaderboardResult.results);
        setMyItems(personalResult.results);
        setError(null);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Expectations could not be loaded.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [sort, user]);

  return (
    <div className="page-width expectations-page">
      <header className="page-heading expectations-heading">
        <div>
          <span className="eyebrow">THE CROWD HAS A FEELING</span>
          <h1>Hype Meter</h1>
          <p>Community expectations for upcoming films, compared with audience ratings after release.</p>
        </div>
        <Link className="button button-outline" to="/upcoming">Browse upcoming <ArrowUpRight size={15} /></Link>
      </header>

      {user && myItems.length > 0 && (
        <section className="my-expectations">
          <div className="section-title-row">
            <div><span className="eyebrow">YOUR CALLS</span><h2>My predictions</h2></div>
          </div>
          <div className="expectation-chip-row">
            {myItems.map((item) => (
              <Link className="expectation-chip" key={item.movieId} to={`/movie/${item.movieId}`}>
                {item.posterUrl && <img src={item.posterUrl} alt="" />}
                <span><strong>{item.title}</strong><small>{item.expectedRating.toFixed(1)} expected · {item.prediction}</small></span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="expectation-leaderboard">
        <div className="section-title-row">
          <div><span className="eyebrow">CINESCOPE COMMUNITY</span><h2>Most anticipated</h2></div>
          <div className="segmented-control" aria-label="Sort predictions">
            <button type="button" className={sort === "anticipated" ? "is-active" : ""} onClick={() => setSort("anticipated")}>
              <Flame size={14} /> Excitement
            </button>
            <button type="button" className={sort === "expected-rating" ? "is-active" : ""} onClick={() => setSort("expected-rating")}>
              <Star size={14} /> Expected rating
            </button>
          </div>
        </div>

        {loading ? (
          <div className="expectation-skeletons" aria-label="Loading expectations" aria-busy="true">
            {Array.from({ length: 5 }, (_, index) => <div className="expectation-skeleton" key={index} />)}
          </div>
        ) : error ? (
          <div className="empty-state collection-state" role="alert">
            <h2>Expectations are unavailable.</h2><p>{error}</p>
          </div>
        ) : items.length ? (
          <div className="expectation-table">
            {items.map((item, index) => (
              <Link className="expectation-row" key={item.movieId} to={`/movie/${item.movieId}`}>
                <span className="expectation-rank">{String(index + 1).padStart(2, "0")}</span>
                {item.posterUrl
                  ? <img className="expectation-poster" src={item.posterUrl} alt="" loading="lazy" />
                  : <span className="expectation-poster expectation-poster-empty" />}
                <span className="expectation-movie-copy">
                  <strong>{item.title}</strong>
                  <small><CalendarDays size={12} /> {releaseDate(item.releaseDate)} · {item.count} {item.count === 1 ? "prediction" : "predictions"}</small>
                </span>
                <span className="expectation-metric"><strong>{item.excitementScore.toFixed(1)}</strong><small>hype / 5</small></span>
                <span className="expectation-metric"><strong>{item.expectedRating.toFixed(1)}</strong><small>expected / 10</small></span>
                <span className={`prediction-pill prediction-${item.prediction}`}>{item.prediction}</span>
                <ArrowUpRight className="expectation-open" size={16} />
              </Link>
            ))}
          </div>
        ) : (
          <div className="empty-state collection-state">
            <h2>No predictions yet.</h2><p>Be the first to add a Hype Meter prediction from an upcoming movie page.</p>
          </div>
        )}
        <p className="hype-disclaimer">Community predictions are opinions, not factual release or financial data. Actual ratings use CineScope community votes.</p>
      </section>
    </div>
  );
}
