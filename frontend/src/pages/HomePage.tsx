import { ArrowDownRight, ArrowRight, Play, Sparkles, TrendingUp } from "lucide-react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import MovieRail from "../components/MovieRail";
import type { ShellContextValue } from "../components/AppShell";
import { useOutletContext } from "react-router-dom";
import { useCatalogMovies } from "../hooks/useCatalogMovies";
import { isLiveCatalog } from "../services/catalog";

const genres = [
  { name: "Drama", count: "Stories that stay", tone: "genre-wine" },
  { name: "Sci-fi", count: "Worlds beyond", tone: "genre-indigo" },
  { name: "Thriller", count: "Keep guessing", tone: "genre-forest" },
  { name: "Romance", count: "Made for two", tone: "genre-rose" },
  { name: "Documentary", count: "Real, remarkable", tone: "genre-slate" },
];

export default function HomePage() {
  const { savedIds, toggleSaved } = useOutletContext<ShellContextValue>();
  const trending = useCatalogMovies("trending");
  const rated = useCatalogMovies("top-rated");

  return (
    <>
      <section className="hero">
        <div className="hero-backdrop" />
        <div className="hero-grain" />
        <div className="hero-content page-width">
          <motion.div
            className="hero-copy"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55 }}
          >
            <div className="hero-kicker"><span className="kicker-line" /> YOUR NEXT GREAT STORY STARTS HERE</div>
            <div className="hero-demo-label">
              {isLiveCatalog ? "GLOBAL FILM CATALOG · TMDB METADATA" : "CINESCOPE · CONCEPT PREVIEW"}
            </div>
            <h1>Find the film<br /><em>that finds you.</em></h1>
            <p className="hero-description">
              From the first frame to the final thought — discover stories worth staying up for.
            </p>
            <div className="hero-meta">
              <span><Sparkles size={14} /> Curated for curious minds</span>
              <span className="meta-separator" />
              <span>Global stories, one screen</span>
            </div>
            <div className="hero-actions">
              <Link to="/explore" className="button button-primary">
                Explore films <ArrowRight size={16} />
              </Link>
              <button className="button button-quiet" onClick={() => window.scrollTo({ top: 630, behavior: "smooth" })}>
                <Play size={15} /> See what’s trending
              </button>
            </div>
          </motion.div>
          <motion.div
            className="hero-side-note"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.45 }}
          >
            <span className="side-note-index">01 <span>/ 04</span></span>
            <span className="side-note-rule" />
            <span>Stories travel<br />without borders.</span>
            <ArrowDownRight size={17} />
          </motion.div>
        </div>
        <div className="hero-bottom page-width">
          <span className="hero-footnote">A WORLD OF FILM, IN YOUR LANGUAGE</span>
          <div className="hero-pagination"><i className="selected" /><i /><i /><i /></div>
          <span className="hero-scroll">SCROLL TO DISCOVER <span>↓</span></span>
        </div>
      </section>

      <div className="page-width home-content">
        <section className="welcome-strip">
          <div className="welcome-icon"><TrendingUp size={18} /></div>
          <div>
            <strong>A world of cinema, picked for you.</strong>
            <span>Explore stories across languages, borders and genres.</span>
          </div>
          <Link to="/languages" className="welcome-link">Choose languages <ArrowRight size={15} /></Link>
        </section>

        <MovieRail
          title="In the conversation"
          eyebrow="WHAT PEOPLE ARE WATCHING"
          movies={trending.movies}
          savedIds={savedIds}
          onToggleSaved={toggleSaved}
          loading={trending.loading}
          error={trending.error}
          onRetry={trending.retry}
        />
        <MovieRail
          title={isLiveCatalog ? "Highest rated on TMDB" : "Stories with staying power"}
          eyebrow={isLiveCatalog ? "TMDB USER SCORES" : "COMMUNITY FAVORITES"}
          movies={rated.movies}
          savedIds={savedIds}
          onToggleSaved={toggleSaved}
          to="/top-rated"
          loading={rated.loading}
          error={rated.error}
          onRetry={rated.retry}
        />

        <section className="content-section genre-section">
          <div className="section-heading">
            <div><span className="eyebrow">FOLLOW A FEELING</span><h2>What are you in the mood for?</h2></div>
            <Link className="text-link" to="/explore">All genres <ArrowRight size={16} /></Link>
          </div>
          <div className="genre-grid">
            {genres.map((genre, index) => (
              <motion.div
                className={`genre-card ${genre.tone}`}
                key={genre.name}
                whileHover={{ y: -3 }}
                transition={{ duration: 0.16 }}
              >
                <span className="genre-index">0{index + 1}</span>
                <div><span className="genre-count">{genre.count}</span><h3>{genre.name}</h3></div>
                <ArrowRight size={17} className="genre-arrow" />
              </motion.div>
            ))}
          </div>
        </section>

        <section className="language-feature">
          <div className="language-feature-copy">
            <span className="eyebrow">CINEMA HAS NO SINGLE LANGUAGE</span>
            <h2>Hear the world<br />in your own way.</h2>
            <p>Find original-language films, discover dubbed releases, and make the experience yours.</p>
            <Link to="/languages" className="button button-outline">Set your languages <ArrowRight size={15} /></Link>
          </div>
          <div className="language-cloud" aria-label="Popular film languages">
            {["தமிழ்", "한국어", "हिन्दी", "日本語", "English", "తెలుగు", "Français", "മലയാളം"].map((item, index) => (
              <span key={item} className={`language-chip language-chip-${index % 4}`}>{item}</span>
            ))}
            <div className="language-orbit orbit-one" />
            <div className="language-orbit orbit-two" />
          </div>
        </section>
      </div>
    </>
  );
}
