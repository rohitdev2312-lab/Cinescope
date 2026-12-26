import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import type { Movie } from "../data/movies";
import MovieCard from "./MovieCard";

type Props = {
  title: string;
  eyebrow?: string;
  movies: Movie[];
  savedIds: string[];
  onToggleSaved: (movie: Movie) => void;
  to?: string;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
};

export default function MovieRail({
  title,
  eyebrow,
  movies,
  savedIds,
  onToggleSaved,
  to = "/explore",
  loading = false,
  error = null,
  onRetry,
}: Props) {
  return (
    <section className="content-section">
      <div className="section-heading">
        <div>
          {eyebrow && <span className="eyebrow">{eyebrow}</span>}
          <h2>{title}</h2>
        </div>
        <Link className="text-link" to={to}>
          See all <ArrowRight size={16} />
        </Link>
      </div>
      {loading ? (
        <div className="movie-rail movie-rail-skeleton" aria-label={`Loading ${title}`} aria-busy="true">
          {Array.from({ length: 6 }, (_, index) => <div className="movie-skeleton" key={index}><span /><i /><b /></div>)}
        </div>
      ) : error ? (
        <div className="catalog-inline-error" role="alert">
          <span>{error}</span>
          {onRetry && <button onClick={onRetry}>Retry</button>}
        </div>
      ) : movies.length ? (
        <div className="movie-rail">
          {movies.map((movie) => (
            <MovieCard
              key={movie.id}
              movie={movie}
              saved={savedIds.includes(movie.id)}
              onToggleSaved={onToggleSaved}
            />
          ))}
        </div>
      ) : (
        <p className="catalog-empty">No titles are available in this list.</p>
      )}
    </section>
  );
}
