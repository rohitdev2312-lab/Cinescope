# CineScope API — Phases 3–9

The current API is an Express TMDB gateway with optional MongoDB persistence for fetched movie metadata, email/password authentication, ratings, reviews, upcoming-release preferences, community expectations, and CineBot. Other community workflows are planned for later phases.

## Configuration and security

- Configure TMDB's API Read Access Token as `TMDB_ACCESS_TOKEN` in `backend/.env`.
- Never set this credential in a `VITE_*` variable or include it in browser requests.
- The frontend talks to `/api`; Vite proxies it to `http://localhost:4000` during development.
- When `MONGODB_URI` is configured, the backend connects before listening and upserts fetched movie metadata. Without it, health reports `database.status: "not_configured"` and TMDB reads remain available without persistence.
- Authentication requires MongoDB and a `JWT_SECRET` of at least 32 characters. Sessions use an HTTP-only cookie; production uses `SameSite=None; Secure` for separate frontend/API hosts. Set `CORS_ORIGINS` to the exact frontend origin(s).
- Password reset email requires all `SMTP_*` settings in `backend/.env`; without them, reset requests return `503 EMAIL_NOT_CONFIGURED`. Reset tokens are one-time, expire after 30 minutes, and are stored as hashes.
- `CORS_ORIGINS` is a comma-separated allowlist for non-proxied browser deployments.
- Responses sourced from TMDB are labeled and include its non-endorsement attribution.
- Optional CineBot provider settings are `LLM_API_URL`, `LLM_API_KEY`, and `LLM_MODEL`. The endpoint must accept OpenAI-compatible chat-completions requests. CineBot refuses to invent unavailable facts and reports provider or data failures explicitly.

## Endpoints

All endpoints are under `/api`.

Signup accepts `{ "username": "FilmFan", "email": "fan@example.com", "password": "at least 8 characters" }`. Login and forgot-password accept `email`; reset-password accepts `token` and `password`. Requests use JSON. Passwords are hashed with scrypt; JWTs are not exposed to browser JavaScript.

Auth and engagement writes require the HTTP-only session cookie. Rating values must be integers from 1–10; verified flags are assigned only by trusted server workflows, not submitted by clients. Reviews allow multiple entries per user/movie and support a spoiler flag. Likes and helpful votes are idempotent per user/review.

Expectation writes require the session cookie and upsert one prediction per user/movie. Predictions close after the movie's stored release date. Release reminders save preferences only: no email, push, or scheduled delivery is active yet. Reminder dates use the selected region's TMDB release record when a region is supplied; without a region, the catalog release date is used. Responses include the date source and source URL.

Validation errors return `400`, duplicate signup credentials return `409`, invalid credentials or sessions return `401`, missing resources return `404`, unavailable database/configuration returns `503`, and expired or consumed reset links return `400`. An unavailable regional release date or closed expectation voting returns `409`. Auth endpoints are rate-limited. Never treat TMDB's external score as the CineScope community rating.

| Method and path | Description |
|---|---|
| `GET /health` | API status, TMDB configuration, and MongoDB connection status |
| `POST /auth/signup` | Create an email/password account |
| `POST /auth/login` | Sign in and set the session cookie |
| `GET /auth/me` | Return the current authenticated profile |
| `POST /auth/logout` | Clear the session and revoke its token version |
| `POST /auth/forgot-password` | Request a reset email (generic response for unknown addresses) |
| `POST /auth/reset-password` | Consume a valid reset token and set a new password |
| `GET /ratings/top` | CineScope community top-rated movies |
| `GET /movies/{id}/ratings` | Rating average, count, verified count, distribution, and your rating |
| `PUT /movies/{id}/ratings` | Create or update your one rating (`{ "value": 8 }`) |
| `DELETE /movies/{id}/ratings` | Remove your rating |
| `GET /movies/{id}/reviews` | Movie reviews, sorted by `latest` or `popular` |
| `POST /movies/{id}/reviews` | Create a review (`{ "body": "...", "spoiler": false }`) |
| `GET /reviews` | Global reviews, sorted by `latest` or `popular` |
| `PATCH /reviews/{reviewId}` | Edit your own review |
| `DELETE /reviews/{reviewId}` | Delete your review and its comments/votes |
| `PUT` / `DELETE /reviews/{reviewId}/like` | Add/remove your like |
| `PUT` / `DELETE /reviews/{reviewId}/helpful` | Add/remove your helpful vote |
| `GET /reviews/{reviewId}/comments` | List comments on a review |
| `POST /reviews/{reviewId}/comments` | Add a comment (`{ "body": "...", "spoiler": false }`) |
| `DELETE /reviews/{reviewId}/comments/{commentId}` | Delete your comment |
| `GET /users/me/reviews` | Your review history |
| `GET /users/me/ratings` | Your rating history |
| `GET /upcoming/recently-added` | Recently persisted upcoming titles; accepts `page`, `region`, and `original_language` |
| `GET /movies/{id}/expectations` | Community expectation average, prediction distribution, and your prediction when signed in |
| `PUT /movies/{id}/expectations` | Upsert your prediction (`expectedRating` 1–10, `excitementScore` 1–5, `prediction`: `hit`, `average`, or `flop`) |
| `DELETE /movies/{id}/expectations` | Remove your prediction |
| `GET /users/me/expectations` | Your saved upcoming predictions |
| `GET /expectations/leaderboard` | Upcoming expectation leaderboard; `sort=anticipated` or `expected-rating` |
| `PUT /movies/{id}/reminder` | Save a reminder preference (`leadDays`: 0, 1, 7, or 30; optional ISO 3166-1 alpha-2 `region`) |
| `DELETE /movies/{id}/reminder` | Remove your reminder preference |
| `GET /users/me/reminders` | Your saved reminder preferences |
| `GET /chat/sessions` | List your CineBot sessions |
| `POST /chat/sessions` | Create a session (`title`, `language=en|ta`, `spoilerFree`, optional TMDB `movieContextId`) |
| `GET /chat/sessions/{sessionId}` | Get a session and its message history |
| `PATCH /chat/sessions/{sessionId}` | Update title, language, spoiler mode, or movie context |
| `DELETE /chat/sessions/{sessionId}` | Delete a session and its messages |
| `POST /chat/sessions/{sessionId}/message` | Send `{ "message": "..." }` and receive the grounded assistant reply |
| `GET /community/posts` | List published community discussions |
| `POST /community/posts` | Publish a post; optional TMDB `movieId` and `spoiler` flag |
| `PUT` / `DELETE /community/posts/{postId}/like` | Add/remove your post like |
| `GET /community/posts/{postId}/comments` | List comments on a post |
| `POST /community/posts/{postId}/comments` | Add a post comment |
| `PUT` / `DELETE /users/{userId}/follow` | Follow/unfollow a member |
| `GET /notifications` | List your notifications |
| `PUT /notifications/read` | Mark all notifications read |
| `POST /reports` | Report a post, review, comment, or user |
| `POST /community/posts/{postId}/poll` | Add a poll to a post you own |
| `PUT /polls/{pollId}/vote` | Vote for one poll option |
| `GET /admin/summary` | Administrator platform metrics |
| `GET /admin/reports` | Administrator open reports |
| `PATCH /admin/reports/{reportId}` | Change report status |
| `PATCH /admin/posts/{postId}` | Publish, hide, or remove a community post |
| `GET /languages` | TMDB spoken-language catalog |
| `GET /movies` | Popular catalog results (default movie discovery list) |
| `GET /movies/trending` | Trending films; `time_window=day\|week` |
| `GET /movies/popular` | Popular films |
| `GET /movies/top-rated` | TMDB user-score ranking |
| `GET /movies/upcoming` | Upcoming films |
| `GET /upcoming` | Upcoming films (API alias) |
| `GET /movies/search?q={query}` | Search movie titles |
| `GET /movies/{id}` | Movie details, credits, videos, regional release dates, and provider availability |

List and search endpoints accept `page` (1–500), optional TMDB display `language` (for example `en-US`), and optional two-letter `region` (for example `IN`). Upcoming lists additionally accept `original_language` (ISO 639-1, for example `ta`); the backend uses TMDB's region-aware discover endpoint and date sorting for that filter. Search requires a trimmed `q` of 1–120 characters.

## Response shapes

Movie list endpoints return:

```json
{
  "page": 1,
  "totalPages": 1,
  "totalResults": 0,
  "results": [],
  "source": "TMDB",
  "attribution": "This product uses the TMDB API but is not endorsed or certified by TMDB."
}
```

Each list result includes a TMDB id, title and original title, overview, release date, original language code, genre names, poster/backdrop URLs, TMDB user score and vote count, and popularity. Regional release-date items explicitly identify their source as `TMDB` or `official`; a TMDB date is not presented as independently verified.

Movie detail responses wrap a result in `movie`. Details include runtime, director and cast, production companies/countries, spoken languages, YouTube trailer URL when available, and regional release-date records containing `source`, `sourceUrl`, and optional verification time. An independently recorded official date must include its source URL; TMDB dates link to the TMDB movie record. Provider names are grouped by country and include the provider link returned by TMDB, attributed to JustWatch through TMDB.

## Errors

Errors use a stable JSON shape:

```json
{
  "error": {
    "code": "INVALID_REQUEST",
    "message": "One or more query parameters are invalid."
  }
}
```

Validation errors return HTTP 400, a disallowed browser origin returns HTTP 403, an unconfigured TMDB token or unavailable database returns HTTP 503, an unknown movie id returns HTTP 404, a missing regional release date or closed expectation window returns HTTP 409, and TMDB/network failures return HTTP 502. The client must display these failures; it must not silently substitute sample data while configured for TMDB.

## Database collections

Mongoose models explicitly target `users`, `movies`, `reviews`, `ratings`, `review_likes`, `review_helpful_votes`, `expectations`, `release_reminders`, `watchlists`, `favourites`, `comments`, `community_posts`, `polls`, `poll_votes`, `notifications`, `chat_sessions`, `chat_messages`, `reports`, `battle_votes`, `follows`, and `custom_collections`. User records include hidden password/reset-token hashes and a token version used to revoke sessions. Unique indexes enforce one rating and one expectation per user/movie, one reminder per user/movie, one like/helpful vote per user/review, one watchlist/favourite entry per user/movie, one poll vote per user/poll, and one vote per user/battle pair. Reviews intentionally have no unique user/movie constraint.

Create indexes with `npm run db:indexes` from the backend directory after configuring `MONGODB_URI`. The command creates declared indexes; it does not drop existing indexes.

