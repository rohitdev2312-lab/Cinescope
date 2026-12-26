import { useEffect, useState } from "react";
import { ArrowLeft, ArrowUpRight, CalendarDays, Clock3, Globe2, Star } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { catalog, movieRegion, type MovieDetails } from "../services/catalog";
import MovieCommunitySection from "../components/MovieCommunitySection";
import HypeMeter from "../components/HypeMeter";

const releaseTypeLabels: Record<number, string> = {
  1: "Premiere",
  2: "Limited theatrical",
  3: "Theatrical",
  4: "Digital",
  5: "Physical",
  6: "TV",
};

function formatDate(value: string | null | undefined): string {
  if (!value) return "Release date unavailable";
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.valueOf())
    ? "Release date unavailable"
    : new Intl.DateTimeFormat("en", { dateStyle: "long" }).format(date);
}

function MovieDetailsLoading() {
  return (
    <div className="page-width detail-loading" aria-label="Loading movie details" aria-busy="true">
      <div className="detail-skeleton-poster" />
      <div className="detail-skeleton-copy"><i /><i /><i /><i /><span /></div>
    </div>
  );
}

export default function MovieDetailsPage() {
  const { id = "" } = useParams();
  const [movie, setMovie] = useState<MovieDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    catalog.details(id, controller.signal).then(setMovie).catch((cause: unknown) => {
      if (controller.signal.aborted) return;
      setMovie(null);
      setError(cause instanceof Error ? cause.message : "The movie details could not be loaded.");
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [id, attempt]);

  if (loading) return <MovieDetailsLoading />;

  if (error || !movie) {
    return (
      <div className="page-width detail-error" role="alert">
        <Link to="/explore" className="back-link"><ArrowLeft size={15} /> Back to Explore</Link>
        <div className="empty-state">
          <h1>We couldn’t load this movie.</h1>
          <p>{error ?? "The movie service returned no details."}</p>
          <button className="button button-outline" onClick={() => setAttempt((value) => value + 1)}>Try again</button>
        </div>
      </div>
    );
  }

  const regionalDates = movie.releaseDates.filter((release) => !movieRegion || release.country === movieRegion);
  const watchProviders = movie.watchProviders.filter((entry) => !movieRegion || entry.country === movieRegion);
  const backdrop = movie.backdropUrl
    ? { backgroundImage: `linear-gradient(90deg, #08090bf5 0%, #08090bbf 52%, #08090b46 100%), linear-gradient(0deg,#08090b,transparent 58%), url("${movie.backdropUrl}")` }
    : undefined;

  return (
    <div className="movie-details-page">
      <section className="movie-detail-hero" style={backdrop}>
        <div className="page-width movie-detail-hero-inner">
          <Link to="/explore" className="back-link"><ArrowLeft size={15} /> Back to Explore</Link>
          <div className="movie-detail-title">
            {movie.posterUrl && <img className="detail-poster" src={movie.posterUrl} alt={`${movie.title} poster`} />}
            <div className="detail-heading-copy">
              <span className="detail-source">MOVIE DETAILS · TMDB</span>
              <h1>{movie.title}</h1>
              {movie.originalTitle !== movie.title && <p className="detail-original-title">{movie.originalTitle}</p>}
              <div className="detail-meta">
                {movie.releaseDate && <span><CalendarDays size={14} /> {formatDate(movie.releaseDate)}</span>}
                {movie.runtime !== null && <span><Clock3 size={14} /> {movie.runtime} min</span>}
                {movie.spokenLanguages.length > 0 && <span><Globe2 size={14} /> {movie.spokenLanguages.map((item) => item.name).join(", ")}</span>}
              </div>
              <div className="detail-genres">
                {movie.genres.map((genre) => <span key={genre}>{genre}</span>)}
              </div>
              <div className="detail-score">
                {movie.rating !== null ? (
                  <>
                    <span className="detail-score-mark"><Star size={18} fill="currentColor" /></span>
                    <strong>{movie.rating.toFixed(1)}<small> / 10</small></strong>
                    <span className="detail-score-caption">TMDB user score · {(movie.tmdbVoteCount ?? 0).toLocaleString()} votes<br />Not a CineScope community rating</span>
                  </>
                ) : <span className="detail-score-caption">TMDB user score unavailable</span>}
              </div>
              {movie.trailerUrl && (
                <a className="button button-primary detail-trailer" href={movie.trailerUrl} target="_blank" rel="noreferrer">
                  Watch trailer <ArrowUpRight size={15} />
                </a>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="page-width movie-detail-content">
        <section className="detail-overview">
          <span className="eyebrow">THE STORY</span>
          <h2>Overview</h2>
          <p>{movie.descriptor || "An overview is not available from TMDB."}</p>
        </section>

        <MovieCommunitySection movieId={movie.id} />
        <HypeMeter movieId={movie.id} releaseDate={movie.releaseDate} />

        <div className="detail-columns">
          <div className="detail-main-column">
            {movie.credits.cast.length > 0 && (
              <section className="detail-section">
                <span className="eyebrow">ON SCREEN</span>
                <h2>Cast</h2>
                <div className="cast-grid">
                  {movie.credits.cast.slice(0, 8).map((person) => (
                    <div className="cast-person" key={person.id}>
                      {person.profileUrl
                        ? <img src={person.profileUrl} alt="" loading="lazy" />
                        : <span className="cast-placeholder"><Globe2 size={17} /></span>}
                      <span><strong>{person.name}</strong><small>{person.character || "Cast"}</small></span>
                    </div>
                  ))}
                </div>
              </section>
            )}
            {movie.productionCompanies.length > 0 && (
              <section className="detail-section">
                <span className="eyebrow">BEHIND THE FILM</span>
                <h2>Production</h2>
                <p>{movie.credits.director ? `Directed by ${movie.credits.director}. ` : ""}
                  {movie.productionCompanies.join(" · ")}</p>
                {movie.productionCountries.length > 0 && (
                  <p className="detail-secondary">Production countries: {movie.productionCountries.map((country) => country.name).join(", ")}</p>
                )}
              </section>
            )}
          </div>

          <aside className="detail-side-column">
            <section className="detail-side-card">
              <span className="eyebrow">RELEASE INFORMATION</span>
              <h2>Release dates</h2>
              {regionalDates.length ? (
                <ul className="release-list">
                  {regionalDates.slice(0, 6).map((release, index) => (
                    <li key={`${release.country}-${release.date}-${index}`}>
                      <span>{release.country} · {releaseTypeLabels[release.type] ?? "Release"}</span>
                      <a href={release.sourceUrl} target="_blank" rel="noreferrer">
                        {release.source} source
                      </a>
                      <strong>{formatDate(release.date.slice(0, 10))}</strong>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="detail-secondary">No regional release dates are available for this selection.</p>
              )}
            </section>
            <section className="detail-side-card">
              <span className="eyebrow">STREAMING AVAILABILITY</span>
              <h2>Where to watch</h2>
              {watchProviders.length ? watchProviders.map((availability) => {
                const providerNames = [...availability.flatrate, ...availability.rent, ...availability.buy];
                return (
                  <div className="provider-region" key={availability.country}>
                    <span>{availability.country}</span>
                    {providerNames.length
                      ? <p>{providerNames.join(" · ")}</p>
                      : <p>No provider listing was returned for this region.</p>}
                    <a href={availability.link} target="_blank" rel="noreferrer">
                      Availability via JustWatch <ArrowUpRight size={12} />
                    </a>
                  </div>
                );
              }) : (
                <p className="detail-secondary">No provider availability is available for this region.</p>
              )}
              <p className="provider-attribution">Streaming provider data via JustWatch through TMDB. Availability can change.</p>
            </section>
          </aside>
        </div>
        <p className="detail-attribution">Movie metadata and images from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
      </div>
    </div>
  );
}
