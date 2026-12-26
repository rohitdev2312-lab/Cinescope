import { useEffect, useMemo, useState } from "react";
import { Bell, BellRing, CalendarDays, ChevronDown } from "lucide-react";
import { Link, useOutletContext } from "react-router-dom";
import type { ShellContextValue } from "../components/AppShell";
import MovieCard from "../components/MovieCard";
import { useAuth } from "../auth/AuthContext";
import type { Movie } from "../data/movies";
import { catalog, isLiveCatalog, movieRegion } from "../services/catalog";
import { upcomingApi, type RecentlyAddedMovie, type ReleaseReminder } from "../services/upcoming";

const languageOptions = [
  ["All languages", ""], ["English", "en"], ["Tamil", "ta"], ["Telugu", "te"],
  ["Malayalam", "ml"], ["Kannada", "kn"], ["Hindi", "hi"], ["Bengali", "bn"],
  ["Marathi", "mr"], ["Punjabi", "pa"], ["Gujarati", "gu"], ["Odia", "or"],
  ["Assamese", "as"], ["Urdu", "ur"],
  ["Korean", "ko"], ["Japanese", "ja"], ["Chinese", "zh"], ["Spanish", "es"],
  ["French", "fr"], ["German", "de"], ["Italian", "it"], ["Portuguese", "pt"],
  ["Arabic", "ar"], ["Turkish", "tr"], ["Thai", "th"], ["Indonesian", "id"], ["Russian", "ru"],
];
const regionOptions = [
  ["All regions", ""], ["India", "IN"], ["United States", "US"], ["United Kingdom", "GB"],
  ["South Korea", "KR"], ["Japan", "JP"], ["France", "FR"], ["Germany", "DE"],
];

function languageName(code: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(code) ?? code;
  } catch {
    return code || "Language unavailable";
  }
}

function asMovie(movie: RecentlyAddedMovie): Movie {
  return {
    id: String(movie.id),
    title: movie.title,
    originalTitle: movie.title,
    descriptor: movie.overview,
    language: languageName(movie.originalLanguage),
    genres: movie.genres,
    rating: null,
    tmdbVoteCount: 0,
    posterUrl: movie.posterUrl,
    backdropUrl: movie.backdropUrl,
    releaseDate: movie.releaseDate,
    tone: "poster-blue",
    source: "TMDB",
  };
}

function formatReleaseDate(value: string | null | undefined): string {
  if (!value) return "Release date unavailable";
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.valueOf())
    ? "Release date unavailable"
    : new Intl.DateTimeFormat("en", { month: "long", day: "numeric", year: "numeric" }).format(date);
}

function countdown(value: string | null | undefined): string {
  if (!value) return "Date unavailable";
  const date = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(date.valueOf())) return "Date unavailable";
  const days = Math.ceil((date.getTime() - Date.now()) / 86_400_000);
  if (days < 0) return "Date passed";
  if (days === 0) return "Releases today";
  if (days === 1) return "Tomorrow";
  return `In ${days} days`;
}

function monthLabel(value: string | null | undefined): string {
  if (!value) return "Date to be announced";
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.valueOf())
    ? "Date to be announced"
    : new Intl.DateTimeFormat("en", { month: "long", year: "numeric" }).format(date);
}

export default function UpcomingPage() {
  const { savedIds, toggleSaved } = useOutletContext<ShellContextValue>();
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const [region, setRegion] = useState(movieRegion);
  const [originalLanguage, setOriginalLanguage] = useState("");
  const [movies, setMovies] = useState<Movie[]>([]);
  const [recentlyAdded, setRecentlyAdded] = useState<Movie[]>([]);
  const [reminders, setReminders] = useState<ReleaseReminder[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [totalResults, setTotalResults] = useState(0);
  const [loading, setLoading] = useState(true);
  const [recentError, setRecentError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reminderError, setReminderError] = useState<string | null>(null);
  const [savingReminder, setSavingReminder] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    catalog.list("upcoming", page, undefined, { region, originalLanguage })
      .then((result) => {
        if (!active) return;
        setMovies(result.results);
        setTotalPages(result.totalPages);
        setTotalResults(result.totalResults);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Upcoming movies could not be loaded.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page, region, originalLanguage]);

  useEffect(() => {
    if (!isLiveCatalog) {
      setRecentlyAdded([]);
      setRecentError(null);
      return;
    }
    let active = true;
    upcomingApi.listRecentlyAdded({ region: region || undefined, originalLanguage: originalLanguage || undefined })
      .then((result) => {
        if (active) {
          setRecentlyAdded(result.results.map(asMovie));
          setRecentError(null);
        }
      })
      .catch((cause: unknown) => {
        if (active) setRecentError(cause instanceof Error ? cause.message : "Recently added titles could not be loaded.");
      });
    return () => { active = false; };
  }, [region, originalLanguage]);

  useEffect(() => {
    if (!user) {
      setReminders([]);
      setReminderError(null);
      return;
    }
    let active = true;
    upcomingApi.listMyReminders()
      .then((result) => { if (active) setReminders(result.results); })
      .catch((cause: unknown) => {
        if (active) setReminderError(cause instanceof Error ? cause.message : "Your reminders could not be loaded.");
      });
    return () => { active = false; };
  }, [user]);

  const reminderIds = useMemo(() => new Set(reminders.map((item) => String(item.movieId))), [reminders]);
  const groupedMovies = useMemo(() => {
    const groups = new Map<string, Movie[]>();
    for (const movie of movies) {
      const month = monthLabel(movie.releaseDate);
      groups.set(month, [...(groups.get(month) ?? []), movie]);
    }
    return [...groups.entries()];
  }, [movies]);

  async function toggleReminder(movie: Movie) {
    setSavingReminder(movie.id);
    setReminderError(null);
    try {
      if (reminderIds.has(movie.id)) {
        await upcomingApi.deleteReminder(movie.id);
        setReminders((current) => current.filter((item) => String(item.movieId) !== movie.id));
      } else {
        if (isLiveCatalog) await catalog.details(movie.id);
        const { reminder } = await upcomingApi.setReminder(movie.id, 7, region || undefined);
        setReminders((current) => [...current.filter((item) => item.movieId !== reminder.movieId), reminder]);
      }
    } catch (cause) {
      setReminderError(cause instanceof Error ? cause.message : "The reminder could not be saved.");
    } finally {
      setSavingReminder(null);
    }
  }

  return (
    <div className="page-width upcoming-page">
      <header className="page-heading upcoming-heading">
        <div>
          <span className="eyebrow">ON THE HORIZON</span>
          <h1>Coming soon</h1>
          <p>Upcoming films by original language and release region. Regional dates can differ.</p>
        </div>
        {!loading && !error && (
          <span className="result-count">
            {isLiveCatalog
              ? `${totalResults.toLocaleString()} TMDB titles`
              : `${movies.length} preview titles`}
          </span>
        )}
      </header>

      <section className="upcoming-filter-bar" aria-label="Upcoming movie filters">
        <label>
          <span>Release region</span>
          <span className="upcoming-select-wrap">
            <select value={region} onChange={(event) => { setRegion(event.target.value); setPage(1); }}>
              {regionOptions.map(([label, code]) => <option value={code} key={label}>{label}</option>)}
            </select>
            <ChevronDown size={14} />
          </span>
        </label>
        <label>
          <span>Original language</span>
          <span className="upcoming-select-wrap">
            <select value={originalLanguage} onChange={(event) => { setOriginalLanguage(event.target.value); setPage(1); }}>
              {languageOptions.map(([label, code]) => <option value={code} key={label}>{label}</option>)}
            </select>
            <ChevronDown size={14} />
          </span>
        </label>
        <p>
          {isLiveCatalog ? "Dates and language metadata from TMDB." : "Sample preview content."}
          {" "}Original-language filtering does not confirm dubbed audio.
        </p>
      </section>

      {reminderError && <p className="upcoming-inline-error" role="alert">{reminderError}</p>}

      <section className="upcoming-catalog">
        <div className="section-title-row">
          <div><span className="eyebrow">RELEASE CALENDAR</span><h2>Upcoming releases</h2></div>
        </div>
        {loading ? (
          <div className="movie-grid movie-grid-skeleton collection-grid" aria-label="Loading movies" aria-busy="true">
            {Array.from({ length: 10 }, (_, index) => <div className="movie-skeleton" key={index}><span /><i /><b /></div>)}
          </div>
        ) : error ? (
          <div className="empty-state collection-state" role="alert">
            <h2>We couldn’t load upcoming movies.</h2><p>{error}</p>
          </div>
        ) : movies.length ? (
          <>
            {groupedMovies.map(([month, monthMovies]) => (
              <div className="upcoming-month" key={month}>
                <h3><CalendarDays size={16} /> {month}</h3>
                <div className="movie-grid collection-grid">
                  {monthMovies.map((movie) => (
                    <div className="upcoming-movie" key={movie.id}>
                      <MovieCard movie={movie} saved={savedIds.includes(movie.id)} onToggleSaved={toggleSaved} />
                      <div className="upcoming-date-row">
                        <span><strong>{formatReleaseDate(movie.releaseDate)}</strong><small>{countdown(movie.releaseDate)}</small></span>
                        {user && isLiveCatalog ? (
                          <button
                            type="button"
                            className={`reminder-button ${reminderIds.has(movie.id) ? "is-set" : ""}`}
                            onClick={() => void toggleReminder(movie)}
                            disabled={savingReminder === movie.id || !movie.releaseDate}
                            aria-label={reminderIds.has(movie.id) ? `Remove release reminder for ${movie.title}` : `Set release reminder for ${movie.title}`}
                          >
                            {reminderIds.has(movie.id) ? <BellRing size={14} /> : <Bell size={14} />}
                            <span>{savingReminder === movie.id ? "Saving…" : reminderIds.has(movie.id) ? "Reminder set" : "Remind me"}</span>
                          </button>
                        ) : user ? (
                          <span className="reminder-button" aria-disabled="true">Live catalog required</span>
                        ) : (
                          <Link className="reminder-button" to="/login"><Bell size={14} /><span>Sign in for reminders</span></Link>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            {isLiveCatalog && totalPages > 1 && (
              <nav className="pagination" aria-label="Upcoming movie pages">
                <button className="button button-outline" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>Previous</button>
                <span>Page {page} of {totalPages}</span>
                <button className="button button-outline" disabled={page >= totalPages} onClick={() => setPage((value) => Math.min(totalPages, value + 1))}>Next</button>
              </nav>
            )}
          </>
        ) : (
          <div className="empty-state collection-state"><h2>No upcoming films found.</h2><p>Try a different region or language.</p></div>
        )}
      </section>

      {isLiveCatalog && (
        <section className="recently-added-section">
          <div className="section-title-row">
            <div><span className="eyebrow">JUST ADDED TO OUR CATALOG</span><h2>Recently added</h2></div>
          </div>
          {recentError ? (
            <p className="upcoming-inline-error" role="alert">{recentError}</p>
          ) : recentlyAdded.length ? (
            <div className="movie-grid collection-grid">
              {recentlyAdded.slice(0, 8).map((movie) => (
                <MovieCard key={movie.id} movie={movie} saved={savedIds.includes(movie.id)} onToggleSaved={toggleSaved} />
              ))}
            </div>
          ) : (
            <p className="detail-secondary">Recently added titles appear as the catalog is refreshed.</p>
          )}
        </section>
      )}
      <p className="detail-attribution">
        {isLiveCatalog
          ? "Upcoming release data from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB. Saved reminders are preferences only; automatic notification delivery is not active yet."
          : "Preview titles and scores are sample content, not live release data."}
      </p>
    </div>
  );
}
