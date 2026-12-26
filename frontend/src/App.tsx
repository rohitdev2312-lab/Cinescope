import { Route, Routes, useOutletContext } from "react-router-dom";
import AppShell, { type ShellContextValue } from "./components/AppShell";
import HomePage from "./pages/HomePage";
import ExplorePage from "./pages/ExplorePage";
import PlaceholderPage from "./pages/PlaceholderPage";
import MovieRail from "./components/MovieRail";
import { movies } from "./data/movies";
import MovieDetailsPage from "./pages/MovieDetailsPage";
import { isLiveCatalog } from "./services/catalog";
import MovieCollectionPage from "./pages/MovieCollectionPage";
import AuthPage from "./pages/AuthPage";
import ProfilePage from "./pages/ProfilePage";
import { AuthProvider, useAuth } from "./auth/AuthContext";
import { Navigate, useLocation } from "react-router-dom";
import ReviewsPage from "./pages/ReviewsPage";
import CommunityTopRatedPage from "./pages/CommunityTopRatedPage";
import UpcomingPage from "./pages/UpcomingPage";
import ExpectationsPage from "./pages/ExpectationsPage";
import CineBotPage from "./pages/CineBotPage";
import CommunityPage from "./pages/CommunityPage";
import NotificationsPage from "./pages/NotificationsPage";
import AdminPage from "./pages/AdminPage";

function MoviePreviewPage() {
  const { savedIds, toggleSaved } = useOutletContext<ShellContextValue>();
  return (
    <div className="page-width placeholder-page">
      <PlaceholderPage />
      <div className="movie-preview-related">
        <MovieRail title="Find another story" movies={movies.slice(0, 4)} savedIds={savedIds} onToggleSaved={toggleSaved} />
      </div>
    </div>
  );
}

function NotFoundPage() {
  return (
    <div className="page-width placeholder-page">
      <div className="placeholder-card">
        <span className="eyebrow">404 · LOST IN THE EDIT</span>
        <h1>This scene isn’t here.</h1>
        <p>Let’s get you back to the stories.</p>
        <a className="button button-primary" href="/">Go home</a>
      </div>
    </div>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return <div className="page-width auth-loading" role="status">Checking your session…</div>;
  }
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<HomePage />} />
          <Route path="explore" element={<ExplorePage />} />
          <Route path="movie/:id" element={isLiveCatalog ? <MovieDetailsPage /> : <MoviePreviewPage />} />
          <Route path="trending" element={<MovieCollectionPage />} />
          <Route path="upcoming" element={<UpcomingPage />} />
          <Route path="expectations" element={<ExpectationsPage />} />
          <Route path="top-rated" element={<CommunityTopRatedPage />} />
          <Route path="reviews" element={<ReviewsPage />} />
          <Route path="login" element={<AuthPage mode="login" />} />
          <Route path="signup" element={<AuthPage mode="signup" />} />
          <Route path="forgot-password" element={<AuthPage mode="forgot" />} />
          <Route path="profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
          <Route path="cinebot" element={<ProtectedRoute><CineBotPage /></ProtectedRoute>} />
          <Route path="community" element={<CommunityPage />} />
          <Route path="notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
          <Route path="admin" element={<ProtectedRoute><AdminPage /></ProtectedRoute>} />
          {[
            "languages",
            "battle",
            "watchlist",
            "favourites",
            "notifications",
          ].map((path) => <Route key={path} path={path} element={<PlaceholderPage />} />)}
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </AuthProvider>
  );
}
