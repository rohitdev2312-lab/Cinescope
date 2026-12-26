import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import MovieCard from "../components/MovieCard";
import { useCatalogMovies } from "../hooks/useCatalogMovies";
import type { CatalogKind } from "../services/catalog";
import type { ShellContextValue } from "../components/AppShell";
import { useOutletContext } from "react-router-dom";
import { isLiveCatalog } from "../services/catalog";

const collectionPages: Record<string, {
  kind: Exclude<CatalogKind, "search">;
  title: string;
  eyebrow: string;
  description: string;
}> = {
  "/trending": {
    kind: "trending",
    title: "Trending now",
    eyebrow: "IN THE MOMENT",
    description: "Films finding an audience across the world.",
  },
  "/upcoming": {
    kind: "upcoming",
    title: "Coming soon",
    eyebrow: "ON THE HORIZON",
    description: "Upcoming releases listed by TMDB. Regional dates can differ.",
  },
  "/top-rated": {
    kind: "top-rated",
    title: "Top rated",
    eyebrow: "TMDB USER SCORES",
    description: "Ranked by TMDB users. These are not CineScope community ratings.",
  },
};

export default function MovieCollectionPage() {
  const { pathname } = useLocation();
  const { savedIds, toggleSaved } = useOutletContext<ShellContextValue>();
  const [page, setPage] = useState(1);
  const details = collectionPages[pathname] ?? collectionPages["/trending"];
  const result = useCatalogMovies(details.kind, "", page);

  useEffect(() => {
    setPage(1);
  }, [pathname]);

  return (
    <div className="page-width collection-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">
            {!isLiveCatalog && details.kind === "top-rated" ? "PREVIEW SAMPLE SCORES" : details.eyebrow}
          </span>
          <h1>{details.title}</h1>
          <p>
            {!isLiveCatalog && details.kind === "top-rated"
              ? "Sample scores for layout preview only; not verified ratings."
              : details.description}
          </p>
        </div>
        {!result.loading && !result.error && (
          <span className="result-count">
            {isLiveCatalog ? `${result.totalResults.toLocaleString()} TMDB titles` : `${result.movies.length} preview titles`}
          </span>
        )}
      </div>

      {result.loading ? (
        <div className="movie-grid movie-grid-skeleton collection-grid" aria-label="Loading movies" aria-busy="true">
          {Array.from({ length: 12 }, (_, index) => <div className="movie-skeleton" key={index}><span /><i /><b /></div>)}
        </div>
      ) : result.error ? (
        <div className="empty-state collection-state" role="alert">
          <h2>We couldn’t load this list.</h2>
          <p>{result.error}</p>
          <button className="button button-outline" onClick={result.retry}>Try again</button>
        </div>
      ) : result.movies.length ? (
        <>
          <div className="movie-grid collection-grid">
            {result.movies.map((movie) => (
              <MovieCard
                key={movie.id}
                movie={movie}
                saved={savedIds.includes(movie.id)}
                onToggleSaved={toggleSaved}
              />
            ))}
          </div>
          {isLiveCatalog && result.totalPages > 1 && (
            <nav className="pagination" aria-label="Movie list pagination">
              <button className="button button-outline" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>Previous</button>
              <span>Page {result.page} of {result.totalPages}</span>
              <button className="button button-outline" disabled={page >= result.totalPages} onClick={() => setPage((value) => Math.min(result.totalPages, value + 1))}>Next</button>
            </nav>
          )}
        </>
      ) : (
        <div className="empty-state collection-state">
          <h2>No titles are available in this list.</h2>
          <p>Try again later or explore another collection.</p>
        </div>
      )}
    </div>
  );
}
