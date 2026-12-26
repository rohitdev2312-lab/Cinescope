/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_CATALOG_SOURCE?: string;
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_MOVIE_REGION?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
