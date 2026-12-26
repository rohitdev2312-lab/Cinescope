import { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, Filter, Search, SlidersHorizontal, X } from "lucide-react";
import { useOutletContext, useSearchParams } from "react-router-dom";
import MovieCard from "../components/MovieCard";
import type { ShellContextValue } from "../components/AppShell";
import { useCatalogMovies } from "../hooks/useCatalogMovies";
import { useCatalogLanguages } from "../hooks/useCatalogLanguages";
import { isLiveCatalog } from "../services/catalog";

const genres = ["All", "Drama", "Thriller", "Sci-fi", "Romance", "Comedy"];

export default function ExplorePage() {
  const { savedIds, toggleSaved } = useOutletContext<ShellContextValue>();
  const [params, setParams] = useSearchParams();
  const [language, setLanguage] = useState("All languages");
  const [genre, setGenre] = useState("All");
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [page, setPage] = useState(1);
  const query = params.get("q") ?? "";
  const [search, setSearch] = useState(query);
  const catalogResult = useCatalogMovies(query ? "search" : "popular", query, page);
  const languageOptions = useCatalogLanguages();

  useEffect(() => {
    setPage(1);
  }, [query]);

  const filteredMovies = useMemo(() => {
    const normalizedQuery = query.toLowerCase();
    return catalogResult.movies.filter((movie) => {
      const matchesQuery =
        !normalizedQuery ||
        `${movie.title} ${movie.descriptor} ${movie.language}`.toLowerCase().includes(normalizedQuery);
      const matchesLanguage = language === "All languages" || movie.language === language;
      const matchesGenre = genre === "All" || movie.genres.includes(genre);
      return matchesQuery && matchesLanguage && matchesGenre;
    });
  }, [catalogResult.movies, query, language, genre]);

  function submitSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = new URLSearchParams(params);
    if (search.trim()) next.set("q", search.trim());
    else next.delete("q");
    setParams(next);
    setPage(1);
  }

  function clearFilters() {
    setLanguage("All languages");
    setGenre("All");
    setSearch("");
    setParams({});
    setPage(1);
  }

  const hasClientFilters = language !== "All languages" || genre !== "All";

  return (
    <div className="page-width explore-page">
      <div className="page-heading explore-heading">
        <div>
          <span className="eyebrow">YOUR NEXT FAVORITE IS OUT THERE</span>
          <h1>Explore <span>the world of film.</span></h1>
          <p>Follow a feeling. Find a new point of view.</p>
        </div>
        <span className="result-count">
          {catalogResult.loading
            ? "Loading titles"
            : catalogResult.error
              ? "Catalog unavailable"
              : isLiveCatalog && !hasClientFilters
                ? `${catalogResult.totalResults.toLocaleString()} results`
                : `${filteredMovies.length} ${isLiveCatalog ? "shown on this page" : "preview titles"}`}
        </span>
      </div>

      <div className="explore-toolbar">
        <form className="explore-search" onSubmit={submitSearch}>
          <Search size={17} />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search movie titles"
            aria-label="Search movie titles"
          />
          {search && <button type="button" className="clear-search" onClick={() => { setSearch(""); setParams({}); setPage(1); }} aria-label="Clear search"><X size={15} /></button>}
        </form>
        <button
          className="filter-toggle"
          onClick={() => setFiltersOpen((open) => !open)}
          aria-expanded={filtersOpen}
          aria-controls="explore-filters"
        >
          <SlidersHorizontal size={16} /> Filters
          <ChevronDown className={filtersOpen ? "" : "chevron-collapsed"} size={14} />
        </button>
      </div>

      <div className="explore-layout">
        <aside id="explore-filters" className={`filter-panel ${filtersOpen ? "" : "is-collapsed"}`} aria-label="Explore filters">
          <div className="filter-panel-heading"><span><Filter size={15} /> Refine</span><button onClick={clearFilters}>Reset</button></div>
          <label className="filter-label" htmlFor="language-select">Language</label>
          <div className="select-wrap">
            <select id="language-select" value={language} onChange={(event) => { setLanguage(event.target.value); setPage(1); }}>
              {languageOptions.languages.map((option) => <option key={option}>{option}</option>)}
            </select>
            <ChevronDown size={15} />
          </div>
          {languageOptions.error && <p className="filter-helper language-load-error" role="status">{languageOptions.error}</p>}
          <div className="filter-divider" />
          <span className="filter-label">Genre</span>
          <div className="genre-filter-list">
            {genres.map((item) => (
              <button key={item} className={`genre-filter ${genre === item ? "selected" : ""}`} onClick={() => { setGenre(item); setPage(1); }}>
                <span>{item}</span>{genre === item && <Check size={15} />}
              </button>
            ))}
          </div>
          <div className="filter-divider" />
          <span className="filter-label">Audio</span>
          <button className="audio-filter" disabled aria-describedby="audio-filter-note">
            <span className="checkbox-look" />
            Dubbed versions
          </button>
          <p className="filter-helper" id="audio-filter-note">Dubbed-version data is not available in this catalog integration.</p>
        </aside>

        <section className="explore-results" aria-live="polite">
          <div className="results-topline">
            <div className="active-filters">
              {language !== "All languages" && <button className="filter-chip" onClick={() => { setLanguage("All languages"); setPage(1); }}>{language}<X size={13} /></button>}
              {query && <button className="filter-chip" onClick={() => { setSearch(""); setParams({}); setPage(1); }}>“{query}”<X size={13} /></button>}
              {genre !== "All" && <button className="filter-chip" onClick={() => { setGenre("All"); setPage(1); }}>{genre}<X size={13} /></button>}
              {language === "All languages" && !query && genre === "All" && <span className="all-films-label">{isLiveCatalog ? "All TMDB results" : "All stories, all over"}</span>}
            </div>
            <span className="sort-label">{isLiveCatalog ? "TMDB order" : "Preview order"}</span>
          </div>

          {catalogResult.loading ? (
            <div className="movie-grid movie-grid-skeleton" aria-label="Loading movies" aria-busy="true">
              {Array.from({ length: 8 }, (_, index) => <div className="movie-skeleton" key={index}><span /><i /><b /></div>)}
            </div>
          ) : catalogResult.error ? (
            <div className="empty-state" role="alert">
              <span className="empty-icon"><Search size={21} /></span>
              <h2>We couldn’t load the catalog.</h2>
              <p>{catalogResult.error}</p>
              <button className="button button-outline" onClick={catalogResult.retry}>Try again</button>
            </div>
          ) : filteredMovies.length ? (
            <div className="movie-grid">
              {filteredMovies.map((movie) => (
                <MovieCard
                  key={movie.id}
                  movie={movie}
                  saved={savedIds.includes(movie.id)}
                  onToggleSaved={toggleSaved}
                />
              ))}
            </div>
          ) : (
            <div className="empty-state">
              <span className="empty-icon"><Search size={21} /></span>
              <h2>No films found this time.</h2>
              <p>Try a different title or clear a filter to keep exploring.</p>
              <button className="button button-outline" onClick={clearFilters}>Clear filters</button>
            </div>
          )}
          {isLiveCatalog && !catalogResult.loading && !catalogResult.error && catalogResult.totalPages > 1 && (
            <nav className="pagination" aria-label="Movie results pagination">
              <button className="button button-outline" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>Previous</button>
              <span>Page {catalogResult.page} of {catalogResult.totalPages}</span>
              <button className="button button-outline" disabled={page >= catalogResult.totalPages} onClick={() => setPage((value) => Math.min(catalogResult.totalPages, value + 1))}>Next</button>
            </nav>
          )}
        </section>
      </div>
    </div>
  );
}
