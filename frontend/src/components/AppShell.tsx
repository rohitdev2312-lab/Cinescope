import { useEffect, useMemo, useState } from "react";
import {
  Bell,
  Bot,
  ChevronDown,
  Clapperboard,
  Compass,
  Film,
  Home,
  Languages,
  Menu,
  MessageCircle,
  Search,
  Sparkles,
  Swords,
  TrendingUp,
  UserRound,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import type { Movie } from "../data/movies";
import { isLiveCatalog } from "../services/catalog";
import { useAuth } from "../auth/AuthContext";

export type ShellContextValue = {
  savedIds: string[];
  toggleSaved: (movie: Movie) => void;
  notify: (message: string) => void;
};

const mainLinks = [
  { to: "/", label: "Home", icon: Home, end: true },
  { to: "/explore", label: "Explore", icon: Compass },
  { to: "/trending", label: "Trending", icon: TrendingUp },
  { to: "/upcoming", label: "Upcoming", icon: Clapperboard },
  { to: "/reviews", label: "Reviews", icon: MessageCircle },
  { to: "/community", label: "Community", icon: Film },
];

const moreLinks = [
  { to: "/languages", label: "Languages", icon: Languages },
  { to: "/battle", label: "Movie Battle", icon: Swords },
  { to: "/expectations", label: "Expectations", icon: Sparkles },
  { to: "/top-rated", label: "Top Rated", icon: TrendingUp },
  { to: "/notifications", label: "Notifications", icon: Bell },
];

export default function AppShell() {
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [toast, setToast] = useState("");
  const [search, setSearch] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAuthScreen = ["/login", "/signup", "/forgot-password"].includes(location.pathname);

  useEffect(() => {
    setMobileMenuOpen(false);
    setMoreOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const context = useMemo<ShellContextValue>(
    () => ({
      savedIds,
      toggleSaved: (movie) => {
        const alreadySaved = savedIds.includes(movie.id);
        setSavedIds((current) =>
          alreadySaved ? current.filter((id) => id !== movie.id) : [...current, movie.id],
        );
        setToast(alreadySaved ? "Removed from your preview watchlist" : "Added to your preview watchlist");
      },
      notify: setToast,
    }),
    [savedIds],
  );

  function submitSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = search.trim();
    navigate(query ? `/explore?q=${encodeURIComponent(query)}` : "/explore");
  }

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="header-inner">
          <Link to="/" className="brand" aria-label="CineScope home">
            <span className="brand-mark"><Clapperboard size={19} strokeWidth={2.2} /></span>
            <span>Cine<span>Scope</span></span>
          </Link>

          <nav className="desktop-nav" aria-label="Primary navigation">
            {mainLinks.map(({ to, label, end }) => (
              <NavLink key={to} to={to} end={end} className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}>
                {label}
              </NavLink>
            ))}
            <div className="more-wrap">
              <button
                className={`nav-link more-trigger ${moreOpen ? "active" : ""}`}
                onClick={() => setMoreOpen((open) => !open)}
                aria-expanded={moreOpen}
                aria-haspopup="menu"
              >
                More <ChevronDown size={14} />
              </button>
              <AnimatePresence>
                {moreOpen && (
                  <motion.div
                    className="more-menu"
                    role="menu"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                  >
                    {moreLinks.map(({ to, label, icon: Icon }) => (
                      <Link key={to} to={to} role="menuitem">
                        <Icon size={16} /> {label}
                      </Link>
                    ))}
                    <Link className="tablet-more-link" to="/reviews" role="menuitem"><MessageCircle size={16} /> Reviews</Link>
                    <Link className="tablet-more-link" to="/community" role="menuitem"><Film size={16} /> Community</Link>
                    <Link to="/watchlist" role="menuitem"><Film size={16} /> Watchlist</Link>
                    <Link to="/favourites" role="menuitem"><Sparkles size={16} /> Favourites</Link>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </nav>

          <div className="header-actions">
            <form className="header-search" onSubmit={submitSearch} role="search">
              <Search size={16} aria-hidden="true" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search movies"
                aria-label="Search movies"
              />
              <kbd>/</kbd>
            </form>
            <Link to={user ? "/profile" : "/login"} className="profile-button">
              {user?.username ?? "Sign in"}
            </Link>
            <button
              className="mobile-search-button"
              onClick={() => navigate("/explore")}
              aria-label="Search movies"
            >
              <Search size={19} />
            </button>
            <Link to={user ? "/profile" : "/login"} className="mobile-profile-button" aria-label={user ? `Profile for ${user.username}` : "Sign in"}>
              <UserRound size={19} />
            </Link>
            <button
              className="mobile-menu-button"
              onClick={() => setMobileMenuOpen((open) => !open)}
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X size={21} /> : <Menu size={21} />}
            </button>
          </div>
        </div>
      </header>

      <div className="preview-notice">
        <span className={`preview-dot ${isLiveCatalog ? "live-dot" : ""}`} />
        {isLiveCatalog ? (
          <>TMDB catalog <span className="notice-divider">/</span> External user scores, not CineScope community ratings</>
        ) : (
          <>Preview environment <span className="notice-divider">/</span> Sample catalog, not live movie data</>
        )}
      </div>

      <main id="main-content"><Outlet context={context} /></main>

      <footer className="site-footer">
        <Link to="/" className="brand footer-brand">
          <span className="brand-mark"><Clapperboard size={16} /></span>
          <span>Cine<span>Scope</span></span>
        </Link>
        <span>Discover. Review. Rate. Predict. Chat.</span>
        <span className="footer-preview">
          {isLiveCatalog
            ? <>This product uses the <a href="https://www.themoviedb.org/" target="_blank" rel="noreferrer">TMDB API</a> but is not endorsed or certified by TMDB.</>
            : "A cinematic discovery preview"}
        </span>
      </footer>

      {!isAuthScreen && (
        <button
          className="cinebot-fab"
          onClick={() => navigate("/cinebot")}
          aria-label="Open CineBot"
        >
          <Bot size={19} />
          <span>CineBot</span>
        </button>
      )}

      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        {[
          { to: "/", label: "Home", icon: Home, end: true },
          { to: "/explore", label: "Explore", icon: Compass },
          { to: "/trending", label: "Trending", icon: TrendingUp },
          { to: "/watchlist", label: "Saved", icon: Film },
          { to: "/community", label: "Community", icon: MessageCircle },
        ].map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => `bottom-nav-item ${isActive ? "active" : ""}`}>
            <Icon size={18} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            className="mobile-menu-panel"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
          >
            {[...mainLinks.slice(3), ...moreLinks].map(({ to, label, icon: Icon }) => (
              <Link key={to} to={to}><Icon size={17} />{label}</Link>
            ))}
            <Link to="/watchlist"><Film size={17} />Watchlist</Link>
            <Link to="/favourites"><Sparkles size={17} />Favourites</Link>
            <Link to="/profile"><MessageCircle size={17} />Profile</Link>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {toast && (
          <motion.div
            className="toast"
            role="status"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
          >
            <span className="toast-check"><Sparkles size={14} /></span>{toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
