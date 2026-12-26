# CineScope deployment

## MongoDB Atlas

1. Create an Atlas database user and allow the deployed backend service's outbound IP range.
2. Set `MONGODB_URI` to the private SRV connection string.
3. Run `npm run db:indexes` locally or once against the deployed database.
4. Use a private `JWT_SECRET` of at least 32 characters.

## Render backend

The repository includes `render.yaml` for the Express API.

1. Create a Render Blueprint from this repository and select the backend service.
2. Set `TMDB_ACCESS_TOKEN`, `MONGODB_URI`, `CORS_ORIGINS`, and `FRONTEND_URL`.
3. Set `CORS_ORIGINS` to the exact Vercel frontend origin(s), separated by commas.
4. Set `FRONTEND_URL` to the public frontend origin used in password-reset links.
5. Deploy and verify `https://<api-host>/api/health`.

Optional SMTP and OpenAI-compatible LLM settings are documented in `backend/.env.example`.

## Vercel frontend

1. Set the Vercel project root directory to `cinescope/frontend`.
2. Use `npm run build` as the build command and `dist` as the output directory.
3. Set `VITE_CATALOG_SOURCE=tmdb` for live TMDB data.
4. Set `VITE_API_BASE_URL=https://<api-host>/api`.
5. Set `VITE_MOVIE_REGION` when a default region is desired.
6. Deploy; `vercel.json` rewrites client routes to `index.html`.

Production authentication cookies use `Secure` and `SameSite=None`, so both origins must use HTTPS and CORS must allow the exact frontend origin.

## Pre-deployment checks

```bash
cd cinescope
npm test
npm run build
npm audit --prefix backend
npm audit --prefix frontend
```

Do not deploy with preview credentials in `VITE_*` variables. The TMDB read token, MongoDB URI, JWT secret, SMTP credentials, and LLM key must remain server-side.
