import { ArrowLeft, ArrowRight, Clapperboard } from "lucide-react";
import { Link, useLocation } from "react-router-dom";

const pageDetails: Record<string, { title: string; subtitle: string; eyebrow: string }> = {
  "/trending": { title: "Trending", subtitle: "The stories finding an audience right now.", eyebrow: "IN THE MOMENT" },
  "/upcoming": { title: "Coming soon", subtitle: "Keep an eye on the stories on their way.", eyebrow: "ON THE HORIZON" },
  "/reviews": { title: "Reviews", subtitle: "Thoughtful takes from people who love film.", eyebrow: "THE CONVERSATION" },
  "/community": { title: "Community", subtitle: "A place for your next great movie conversation.", eyebrow: "BETTER TOGETHER" },
  "/languages": { title: "Choose your languages", subtitle: "Make room for stories from everywhere.", eyebrow: "CINEMA WITHOUT BORDERS" },
  "/battle": { title: "Movie Battle", subtitle: "Two films enter. Your community picks a favorite.", eyebrow: "PICK A SIDE" },
  "/expectations": { title: "Hype Meter", subtitle: "Share what you expect before the first frame.", eyebrow: "BEFORE THE PREMIERE" },
  "/top-rated": { title: "Top rated", subtitle: "Community favorites, with their context in view.", eyebrow: "THE CROWD HAS SPOKEN" },
  "/watchlist": { title: "Your watchlist", subtitle: "A little list of stories for another day.", eyebrow: "SAVE IT FOR LATER" },
  "/favourites": { title: "Your favourites", subtitle: "The films you want to keep close.", eyebrow: "YOUR PERSONAL CLASSICS" },
  "/profile": { title: "Your profile", subtitle: "Your film life, all in one place.", eyebrow: "YOUR CINE SCOPE" },
  "/login": { title: "Welcome back", subtitle: "Your next favorite is waiting.", eyebrow: "SIGN IN" },
  "/signup": { title: "Join the conversation", subtitle: "A world of film, seen your way.", eyebrow: "CREATE YOUR ACCOUNT" },
  "/forgot-password": { title: "Reset your password", subtitle: "We’ll help you get back to your films.", eyebrow: "ACCOUNT HELP" },
  "/notifications": { title: "Notifications", subtitle: "Your latest updates, all together.", eyebrow: "WHAT’S NEW" },
};

export default function PlaceholderPage() {
  const { pathname } = useLocation();
  const detail = pageDetails[pathname] ?? {
    title: "A closer look",
    subtitle: "Movie detail pages are coming in a later phase.",
    eyebrow: "MOVIE PREVIEW",
  };

  return (
    <div className="page-width placeholder-page">
      <Link to="/" className="back-link"><ArrowLeft size={15} /> Back to home</Link>
      <div className="placeholder-card">
        <div className="placeholder-art"><Clapperboard size={34} strokeWidth={1.2} /></div>
        <span className="eyebrow">{detail.eyebrow}</span>
        <h1>{detail.title}</h1>
        <p>{detail.subtitle}</p>
        <div className="phase-note">
          <span className="phase-note-dot" />
          This screen is part of the preview foundation. Features will be added in their planned phases.
        </div>
        <Link to="/explore" className="button button-primary">Explore preview films <ArrowRight size={15} /></Link>
      </div>
    </div>
  );
}
