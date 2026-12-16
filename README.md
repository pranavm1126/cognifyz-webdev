# Cognifyz Task Hub

One Express + EJS application that covers **all 8 tasks** of the Cognifyz Technologies web development internship (Levels 1-4). It is a small task manager: public pages and a contact form at the bottom, a secured REST API with background jobs at the top.

## Run it

```bash
npm install
cp .env.example .env     # then edit JWT_SECRET (and ADMIN_EMAIL if you want an admin)
npm start                # http://localhost:3000
npm run smoke            # 32 automated checks across all 8 tasks
```

Requires Node 18+. The SQLite database is created automatically in `data/app.db`.

## Where each task lives

| Task | Requirement | Where to look |
|---|---|---|
| **1** | HTML forms, Express server, form endpoints, EJS rendering | `views/*.ejs`, `src/routes/pages.js` (`POST /contact`), `server.js` |
| **2** | Inline JS validation, server validation, temporary storage | `<script>` at the bottom of `views/contact.ejs`, `src/validators.js`, in-memory `submissions` array in `src/routes/pages.js` |
| **3** | Multi-section layout, transitions/animations, CSS framework | `views/index.ejs`, `public/css/style.css`, Bootstrap 5 (CDN) |
| **4** | Password strength rules, dynamic DOM, client-side routing | `views/register.ejs` + `public/js/auth.js` (strength meter), `public/js/dashboard.js` (hash router: `#/tasks`, `#/weather`, `#/jobs`, `#/profile`) |
| **5** | REST CRUD API + front end that uses it | `src/routes/tasks.js`, `public/js/dashboard.js` (`fetch`) |
| **6** | Database, authentication, authorization | `src/db.js` (SQLite), `src/routes/auth.js` (bcrypt), `src/middleware/auth.js` (JWT cookie, `requireAuth`, `requireRole`, ownership checks) |
| **7** | OAuth, external API, rate limiting, error handling | `src/routes/oauth.js` (GitHub), `src/services/weather.js` + `src/services/http.js` (Open-Meteo, timeout + retry), `src/middleware/rateLimit.js`, `src/middleware/errorHandler.js` |
| **8** | Middleware, background jobs, caching | `src/middleware/requestMeta.js` + morgan + body parsers in `server.js`, `src/services/queue.js` + `src/jobs/handlers.js`, `src/services/cache.js` |

## API reference

All `/api/tasks`, `/api/jobs`, `/api/external` and `/api/admin` routes need a login (cookie set by login/register, or `Authorization: Bearer <token>`).

| Method | Path | Notes |
|---|---|---|
| POST | `/api/auth/register` | `{name, email, password}`, password needs 8+ chars, upper, lower, digit, symbol |
| POST | `/api/auth/login` | `{email, password}` |
| POST | `/api/auth/logout` | clears the cookie |
| GET | `/api/auth/me` | current user |
| GET | `/api/tasks` | `?status=todo&q=text&page=1&limit=20`, responds with `X-Cache: HIT/MISS` |
| GET | `/api/tasks/:id` | 404 if it belongs to someone else |
| POST | `/api/tasks` | `{title, description?, status?, priority?, due_date?}` |
| PUT | `/api/tasks/:id` | full replace (title required) |
| PATCH | `/api/tasks/:id` | partial update |
| DELETE | `/api/tasks/:id` | 204 |
| GET | `/api/external/weather?city=Sangli` | Open-Meteo, cached 10 min, 15 requests/min |
| GET | `/api/jobs` | your recent background jobs + cache stats |
| GET | `/api/admin/users` | admin role only (403 otherwise) |
| GET | `/auth/github`, `/auth/github/callback` | OAuth login, only if configured |

Errors always look like `{ "error": { "message": "...", "details": {...}, "requestId": "..." } }`.

Quick try with curl:

```bash
curl -c jar -X POST localhost:3000/api/auth/register -H 'Content-Type: application/json' \
  -d '{"name":"Pranav","email":"me@example.com","password":"Str0ng!Pass"}'
curl -b jar -X POST localhost:3000/api/tasks -H 'Content-Type: application/json' -d '{"title":"Ship Task 5"}'
curl -b jar localhost:3000/api/tasks
```

## Enable GitHub login (Task 7, optional)

1. GitHub → Settings → Developer settings → OAuth Apps → New OAuth App.
2. Homepage URL `http://localhost:3000`, callback URL `http://localhost:3000/auth/github/callback`.
3. Put the client id and secret in `.env` (`GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`) and restart. A "Continue with GitHub" button appears on the login and register pages.

## Design notes (good answers for your review call)

- **Why SQLite?** Zero setup, real SQL, and the queries are parameterised. Moving to MySQL/MongoDB only touches `src/db.js` and the routes' queries.
- **Why JWT in an httpOnly cookie?** JavaScript on the page cannot read it, so XSS cannot steal the token. `SameSite=Lax` blocks cross-site form posts.
- **Authorization** is two layers: role checks (`requireRole('admin')`) and ownership checks (every task query filters by `user_id`, so other people's ids return 404).
- **Queue and cache are in-process.** That is fine for one server. For several servers, replace `queue.js` with BullMQ + Redis and `cache.js` with a Redis client; the call sites do not change.
- **Not included on purpose:** CSRF tokens (SameSite cookies cover the JSON API) and Helmet (its default CSP blocks the inline scripts Task 2 asks for). Add both before a real production launch.

## Suggested Git history

Commit per task so the repo shows your progress: `task-1-forms-ssr`, `task-2-validation`, … `task-8-middleware-jobs-cache`.
