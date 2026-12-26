import { BookmarkPlus, Check, Star } from "lucide-react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import type { Movie } from "../data/movies";

type Props = {
  movie: Movie;
  saved: boolean;
  onToggleSaved: (movie: Movie) => void;
};

export default function MovieCard({ movie, saved, onToggleSaved }: Props) {
  const imageUrl = movie.posterUrl
    ?? (movie.artwork
      ? `https://images.unsplash.com/${movie.artwork}?auto=format&fit=crop&w=650&q=80`
      : undefined);

  return (
    <motion.article
      className="movie-card"
      whileHover={{ y: -4 }}
      transition={{ duration: 0.18 }}
    >
      <Link
        className={`poster ${movie.tone} ${movie.source === "TMDB" ? "poster-live" : ""}`}
        to={`/movie/${movie.id}`}
        aria-label={`Open ${movie.title} details`}
      >
        {imageUrl && (
          <img
            src={imageUrl}
            alt=""
            loading="lazy"
            onError={(event) => {
              event.currentTarget.style.display = "none";
            }}
          />
        )}
        <span className="poster-vignette" />
        {(movie.tag || movie.source !== "preview") && (
          <span className="poster-tag">{movie.tag ?? (movie.source === "TMDB" ? "TMDB" : "COMMUNITY")}</span>
        )}
        <span className="poster-wordmark">{movie.title}</span>
        <span className="poster-credit">{movie.descriptor}</span>
      </Link>
      <div className="movie-card-info">
        <div className="movie-card-title">
          <div>
            <Link to={`/movie/${movie.id}`} className="movie-title-link">
              {movie.title}
            </Link>
            <span className="movie-language">
              {movie.language} · {movie.source === "TMDB" ? "Original language" : movie.source === "CineScope" ? "Community" : "Preview"}
            </span>
          </div>
          {movie.rating !== null && (
            <span
              className="mini-rating"
              aria-label={`${movie.source === "TMDB" ? "TMDB" : movie.source === "CineScope" ? "CineScope community" : "Sample"} rating ${movie.rating.toFixed(1)} out of 10`}
              title={movie.source === "TMDB"
                ? "TMDB user score, not a CineScope community rating"
                : movie.source === "CineScope"
                  ? `CineScope community rating · ${movie.communityVoteCount ?? 0} votes`
                  : "Sample preview score"}
            >
              <Star size={13} fill="currentColor" />
              {movie.rating.toFixed(1)}
            </span>
          )}
        </div>
        <button
          className={`save-button ${saved ? "is-saved" : ""}`}
          onClick={() => onToggleSaved(movie)}
          aria-label={saved ? `Remove ${movie.title} from watchlist` : `Add ${movie.title} to watchlist`}
          title={saved ? "Saved to watchlist" : "Add to watchlist"}
        >
          {saved ? <Check size={16} /> : <BookmarkPlus size={16} />}
          <span>{saved ? "In watchlist" : "Watchlist"}</span>
        </button>
      </div>
    </motion.article>
  );
}
