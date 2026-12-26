import { useCallback, useEffect, useState } from "react";
import { catalog, type CatalogKind } from "../services/catalog";
import type { Movie } from "../data/movies";

type Result = {
  movies: Movie[];
  loading: boolean;
  error: string | null;
  page: number;
  totalPages: number;
  totalResults: number;
  retry: () => void;
};

export function useCatalogMovies(kind: CatalogKind, query = "", page = 1): Result {
  const [movies, setMovies] = useState<Movie[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [pageInfo, setPageInfo] = useState({ page: 1, totalPages: 1, totalResults: 0 });

  const retry = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    const load = kind === "search"
      ? catalog.search(query, page, controller.signal)
      : catalog.list(kind, page, controller.signal);

    load.then((page) => {
      setMovies(page.results);
      setPageInfo({
        page: page.page,
        totalPages: page.totalPages,
        totalResults: page.totalResults,
      });
    }).catch((cause: unknown) => {
      if (controller.signal.aborted) return;
      setMovies([]);
      setPageInfo({ page: 1, totalPages: 1, totalResults: 0 });
      setError(cause instanceof Error ? cause.message : "The movie catalog could not be loaded.");
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });

    return () => controller.abort();
  }, [kind, query, page, attempt]);

  return { movies, loading, error, ...pageInfo, retry };
}
