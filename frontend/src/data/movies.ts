export type Movie = {
  id: string;
  title: string;
  originalTitle: string;
  descriptor: string;
  language: string;
  genres: string[];
  rating: number | null;
  tmdbVoteCount?: number;
  communityVoteCount?: number;
  artwork?: string;
  posterUrl: string | null;
  backdropUrl: string | null;
  tone: string;
  source: "preview" | "TMDB" | "CineScope";
  releaseDate?: string | null;
  tag?: string;
};

// Preview fixtures are used only when VITE_CATALOG_SOURCE=preview.
export const movies: Movie[] = [
  {
    id: "blue-hour",
    title: "The Blue Hour",
    originalTitle: "The Blue Hour",
    descriptor: "A story between two cities",
    language: "Tamil",
    genres: ["Drama", "Romance"],
    rating: 8.4,
    artwork: "photo-1470252649378-9c29740c9fa8",
    posterUrl: null,
    backdropUrl: null,
    tone: "poster-blue",
    source: "preview",
    tag: "COMMUNITY PICK",
  },
  {
    id: "paper-moons",
    title: "Paper Moons",
    originalTitle: "Paper Moons",
    descriptor: "A little magic after midnight",
    language: "Japanese",
    genres: ["Fantasy", "Drama"],
    rating: 8.1,
    artwork: "photo-1519608487953-e999c86e7455",
    posterUrl: null,
    backdropUrl: null,
    tone: "poster-violet",
    source: "preview",
    tag: "NEW",
  },
  {
    id: "salt-and-sky",
    title: "Salt & Sky",
    originalTitle: "Salt & Sky",
    descriptor: "Where the road meets the sea",
    language: "Malayalam",
    genres: ["Drama", "Romance"],
    rating: 7.9,
    artwork: "photo-1500375592092-40eb2168fd21",
    posterUrl: null,
    backdropUrl: null,
    tone: "poster-teal",
    source: "preview",
  },
  {
    id: "quiet-earth",
    title: "A Quiet Earth",
    originalTitle: "A Quiet Earth",
    descriptor: "The world holds its breath",
    language: "English",
    genres: ["Sci-fi", "Thriller"],
    rating: 8.7,
    artwork: "photo-1470770841072-f978cf4d019e",
    posterUrl: null,
    backdropUrl: null,
    tone: "poster-green",
    source: "preview",
    tag: "TOP RATED",
  },
  {
    id: "red-earth",
    title: "The Red Earth",
    originalTitle: "The Red Earth",
    descriptor: "One summer. One promise.",
    language: "Telugu",
    genres: ["Drama", "Thriller"],
    rating: 7.8,
    artwork: "photo-1500530855697-b586d89ba3ee",
    posterUrl: null,
    backdropUrl: null,
    tone: "poster-red",
    source: "preview",
  },
  {
    id: "after-the-rain",
    title: "After the Rain",
    originalTitle: "After the Rain",
    descriptor: "Some goodbyes take the long way",
    language: "Korean",
    genres: ["Romance", "Drama"],
    rating: 8.2,
    artwork: "photo-1518837695005-2083093ee35b",
    posterUrl: null,
    backdropUrl: null,
    tone: "poster-cyan",
    source: "preview",
  },
  {
    id: "distant-lights",
    title: "Distant Lights",
    originalTitle: "Distant Lights",
    descriptor: "A homecoming in three acts",
    language: "Hindi",
    genres: ["Drama", "Comedy"],
    rating: 7.6,
    artwork: "photo-1519608487953-e999c86e7455",
    posterUrl: null,
    backdropUrl: null,
    tone: "poster-amber",
    source: "preview",
  },
  {
    id: "small-worlds",
    title: "Small Worlds",
    originalTitle: "Small Worlds",
    descriptor: "An unexpected kind of orbit",
    language: "French",
    genres: ["Sci-fi", "Romance"],
    rating: 8.0,
    artwork: "photo-1446776811953-b23d57bd21aa",
    posterUrl: null,
    backdropUrl: null,
    tone: "poster-lilac",
    source: "preview",
  },
];

export const languages = [
  "All languages",
  "Tamil",
  "Telugu",
  "Malayalam",
  "Kannada",
  "Hindi",
  "Bengali",
  "Marathi",
  "Punjabi",
  "Gujarati",
  "Odia",
  "Assamese",
  "Urdu",
  "English",
  "Korean",
  "Japanese",
  "Chinese",
  "Spanish",
  "French",
  "German",
  "Italian",
  "Portuguese",
  "Arabic",
  "Turkish",
  "Thai",
  "Indonesian",
  "Russian",
];
