import { useEffect, useState } from "react";
import { languages as previewLanguages } from "../data/movies";
import { catalog, isLiveCatalog } from "../services/catalog";

export function useCatalogLanguages() {
  const [languages, setLanguages] = useState(previewLanguages);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isLiveCatalog) return;
    const controller = new AbortController();
    catalog.getLanguages(controller.signal).then(setLanguages).catch((cause: unknown) => {
      if (controller.signal.aborted) return;
      setError(cause instanceof Error ? cause.message : "The language catalog could not be loaded.");
    });
    return () => controller.abort();
  }, []);

  return { languages, error };
}
