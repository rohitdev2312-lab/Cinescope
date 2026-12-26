import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import MovieCard from "../components/MovieCard";
import MovieCollectionPage from "./MovieCollectionPage";
import type { ShellContextValue } from "../components/AppShell";
import type { Movie } from "../data/movies";
import { isLiveCatalog } from "../services/catalog";
import { engagementApi, type Paged, type CommunityTopRatedItem } from "../services/engagement";

function toMovie(item: CommunityTopRatedItem): Movie {
  return {
    id: String(item.movieId),
    title: item.movieTitle,
    originalTitle: item.movieTitle,
    descriptor: `${item.count.toLocaleString()} community ratings`,
    language: "Community",
    genres: [],
    rating: item.average,
    communityVoteCount: item.count,
    posterUrl: item.posterUrl,
    backdropUrl: null,
    tone: "poster-violet",
    source: "CineScope",
    tag: "COMMUNITY TOP",
  };
}

export default function CommunityTopRatedPage() {
  if (!isLiveCatalog) return <MovieCollectionPage />;
  return <LiveCommunityTopRatedPage />;
}

function LiveCommunityTopRatedPage() {
  const { savedIds, toggleSaved } = useOutletContext<ShellContextValue>();
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Paged<CommunityTopRatedItem> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    engagementApi.listTopRated(page).then((response) => {
      if (active) setResult(response);
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : "Community rankings could not be loaded.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [page, attempt]);

  const movies = result?.results.map(toMovie) ?? [];
  return (
    <div className="page-width collection-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">CINESCOPE COMMUNITY RATINGS</span>
          <h1>Top rated</h1>
          <p>Ranked by CineScope member ratings, not external user scores.</p>
        </div>
        {result && <span className="result-count">{result.totalResults.toLocaleString()} rated titles</span>}
      </div>
      {loading ? (
        <div className="movie-grid movie-grid-skeleton collection-grid" aria-label="Loading community rankings" aria-busy="true">
          {Array.from({ length: 10 }, (_, index) => <div className="movie-skeleton" key={index}><span /><i /><b /></div>)}
        </div>
      ) : error ? (
        <div className="empty-state collection-state" role="alert">
          <h2>We couldn’t load community rankings.</h2>
          <p>{error}</p>
          <button className="button button-outline" onClick={() => setAttempt((value) => value + 1)}>Try again</button>
        </div>
      ) : movies.length ? (
        <>
          <div className="movie-grid collection-grid">
            {movies.map((movie) => (
              <MovieCard
                key={movie.id}
                movie={movie}
                saved={savedIds.includes(movie.id)}
                onToggleSaved={toggleSaved}
              />
            ))}
          </div>
          {result && result.totalPages > 1 && (
            <nav className="pagination" aria-label="Community ranking pagination">
              <button className="button button-outline" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button>
              <span>Page {page} of {result.totalPages}</span>
              <button className="button button-outline" disabled={page >= result.totalPages} onClick={() => setPage((value) => value + 1)}>Next</button>
            </nav>
          )}
        </>
      ) : (
        <div className="review-empty">
          <h4>No community ratings yet</h4>
          <p>Be the first to rate a movie and help build these rankings.</p>
        </div>
      )}
    </div>
  );
}
