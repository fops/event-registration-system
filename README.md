# Event Registration

An admin application for events, their sessions, attendees and seat-limited registrations.
AdminJS generates the interface; business rules live in small service modules and hold up under
concurrent requests.

- **Live URL:** not deployed yet. See [Deployment](#deployment).
- **Reviewer login (deployed):** provisioned at deploy time, not stored in this repository.

## Quick start

Needs Docker Engine with Compose. No cloud account or API key.

```bash
docker compose up --build -d                  # app, PostgreSQL, S3-compatible storage
docker compose exec app pnpm db:seed          # demo data
```

Open <http://localhost:3000/admin>. These demo accounts come from [docker/local.env](docker/local.env)
and exist **only in a local database**:

| Role  | Email              | Password               |
|-------|--------------------|------------------------|
| Admin | admin@example.test | `Admin-demo-pass-2026` |
| Staff | staff@example.test | `Staff-demo-pass-2026` |

The seed creates 500 events, 2,500 sessions, 15,000 attendees, about 51,000 registrations, 13
users (one deactivated) and 40 banners.

| Task                  | Command                                         |
|-----------------------|-------------------------------------------------|
| Logs                  | `docker compose logs -f app`                    |
| Migrations            | `docker compose exec app pnpm db:migrate` (the one-shot `setup` service also runs them) |
| Replace demo data     | `docker compose exec app pnpm db:seed --reset`  |
| Stop                  | `docker compose down`                           |
| Delete all local data | `docker compose down -v`                        |

To try the optional integrations locally, export `GEMINI_API_KEY`, or `GITHUB_CLIENT_ID` and
`GITHUB_CLIENT_SECRET`, before `docker compose up`.

## Local development

Node 24 and pnpm 10.

```bash
cp .env.example .env
docker compose up -d --wait db storage
pnpm install
pnpm build            # the db:* and storage:init scripts run the compiled output
pnpm storage:init
pnpm db:migrate
pnpm db:seed
pnpm dev              # http://localhost:3000/admin, reloads on change
```

### Tests

```bash
docker compose up -d --wait db storage
pnpm lint && pnpm typecheck
pnpm test --coverage                      # real PostgreSQL and S3; fails below 90%
pnpm exec playwright install chromium     # once
pnpm test:e2e                             # browser tests against the production build
```

`db` creates `events_test` on first start; the browser tests create `events_e2e`. Only the AI
provider, GitHub and (in most tests) object storage are faked.

| Area | What is exercised |
|------|-------------------|
| Rules and concurrency | 30 requests for 5 seats; duplicates; cancel, capacity and event races; invariants enforced by the database alone |
| Security | Roles by direct request, CSRF, session revocation, rate limits, upload validation, GitHub sign-in abuse cases |
| Failure | Storage, database, AI and network failures; lost commit acknowledgement; lock timeouts; interrupted downloads |
| Admin | Every action end to end, filters, hostile query parameters |
| Browser | Inline editing, banner, bulk publish, registering, Staff restrictions, no refetch loops, no uncaught errors |
| Data | Migrations roll back and reapply; seed data obeys the business rules |

## Configuration

Validated at start-up; the process exits with a list of problems. There are no fallbacks to local
disk, in-memory sessions or another database.

| Variable | Required | Default | Notes |
|----------|----------|---------|-------|
| `DATABASE_URL` | yes | | PostgreSQL |
| `SESSION_SECRET` | yes | | At least 32 characters |
| `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | yes | | |
| `S3_REGION` | | `us-east-1` | |
| `S3_FORCE_PATH_STYLE` | | `true` | |
| `NODE_ENV` | | `development` | |
| `PORT` | | `3000` | |
| `COOKIE_SECURE` | | `true` in production | `false` only for local HTTP |
| `TRUST_PROXY` | | `0` | `1` behind Render |
| `DATABASE_POOL_MAX` | | `5` | Minimum is 0 |
| `LOG_LEVEL` | | `info` | |
| `GEMINI_API_KEY` | | | Empty disables the assistant |
| `AI_MODEL`, `AI_BASE_URL` | | `gemini-3.5-flash-lite`, Gemini API | |
| `AI_DAILY_BUDGET` | | `200` | Application-wide, per UTC day |
| `AI_TIMEOUT_MS` | | `10000` | |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | | | Both or neither; neither hides the button |
| `APP_URL` | with GitHub | `RENDER_EXTERNAL_URL` | Public base URL for the callback |
| `SEED_ADMIN_EMAIL/PASSWORD`, `SEED_STAFF_EMAIL/PASSWORD` | seeding | | No built-in defaults |

## Why this stack

| Choice | Reason | What it costs |
|--------|--------|---------------|
| **AdminJS** instead of a custom frontend | The task is an admin panel. Lists, filters, pagination and forms are generated; only the inline editor, banner upload, confirm screens and help panel are custom components. | Heavy bundle, inline scripts that weaken CSP, awkward extension points (below). |
| **Knex** instead of an ORM | The hard part is locking. `FOR SHARE`, `FOR UPDATE` and transaction scope are visible in the code. It is also what the official AdminJS SQL adapter uses. | Row types are declared by hand. |
| **Express + TypeScript** | What AdminJS supports best. | |
| **PostgreSQL locking** instead of distributed locks | The invariants live in one database, so the database is the right arbiter. No Redis to run or fail. | Event-wide operations briefly block that event's registrations. |
| **Vertical slices** instead of horizontal layers | Everything about one capability sits in one folder. | Some small repetition between features. |
| **Pino logs** instead of a monitoring stack | Request IDs plus the host's log viewer answer the questions this app will raise. | No dashboards or alerts. |

**A trade-off made under time pressure:** AdminJS needed four workarounds (below) and ships old
dependencies. I kept it and contained each problem at one seam instead of replacing the framework
or forking it, because the assignment grades use of generated admin tooling.

### Working around AdminJS

- Its SQL adapter can write to any column. It is subclassed to be **read-only**, to filter and sort
  only allowlisted columns, and to never load password hashes
  ([guarded-resource.ts](src/admin/guarded-resource.ts)). All writes go through services.
- Its authenticated router has no CSRF protection and keeps the session ID at login, so login,
  logout and sessions are our own.
- It runs component-less actions with `GET`. Publish, cancel and reactivate therefore have a
  confirm screen that sends a `POST`, and handlers change nothing on `GET`.
- Its form parser writes files to disk. Banners bypass it as a raw request body, and admin routes
  refuse files.

## Architecture

A modular monolith organised by business capability:

```
src/
  features/<name>/
    <name>.constants.ts   named limits and values
    <name>.types.ts       types
    <name>.schema.ts      input validation
    <name>.queries.ts     all database access, including row locks
    services/             one business operation per file: rules and transactions
    <name>.routes.ts      only where HTTP exists: parse, call a service, respond
  admin/          AdminJS resources, action handlers and React components
  routes/         how the public and admin routers are assembled
  infrastructure/ database, migrations, seed, object storage
  shared/         errors, validation, middleware, logging, role policy
```

A service is a function `(context, input)`. It knows nothing about HTTP or AdminJS. Queries are
plain functions, not generic repositories; there are no service classes or injection containers.
React components receive endpoints and limits from the server, so values are defined once.

```mermaid
erDiagram
    events ||--o{ sessions : has
    sessions ||--o{ registrations : receives
    attendees ||--o{ registrations : makes
    events {
        uuid id PK
        text name
        text location
        timestamptz starts_at
        timestamptz ends_at
        text status "draft, published, cancelled"
        text banner_key "nullable"
    }
    sessions {
        uuid id PK
        uuid event_id FK
        text title
        timestamptz starts_at
        timestamptz ends_at
        int capacity "> 0"
    }
    attendees {
        uuid id PK
        text email UK
        text full_name "generated"
    }
    registrations {
        uuid id PK
        uuid session_id FK
        uuid attendee_id FK
        text status "confirmed, cancelled"
        timestamptz registered_at
        timestamptz cancelled_at "nullable"
    }
    users {
        uuid id PK
        text email UK
        text password_hash "argon2id"
        text role "admin, staff"
        boolean is_active
        text github_id UK "nullable"
        timestamptz sessions_valid_after "nullable"
    }
```

Also: `user_sessions` (server-side sessions) and `ai_usage` (daily budget). `registrations` is
unique on `(session_id, attendee_id)`. Foreign keys are `ON DELETE RESTRICT`. The schema is defined
only by [migrations](src/infrastructure/database/migrations).

### Business rules

- Events move `draft → published → cancelled`, or `draft → cancelled`. Cancelled is final.
- Publishing needs at least one session and an end date in the future.
- Sessions stay inside their event; changing event dates cannot strand one.
- Registering needs a published event, a session that has not started and a free seat.
- Capacity cannot drop below confirmed registrations.
- Cancelling an event blocks new registrations and reactivations. **Existing registrations are
  kept unchanged**: they record who had signed up.
- Only unused records can be deleted (draft event without sessions; session or attendee without
  any registration). Users are deactivated, registrations are never deleted.

## Permissions and sign-in

| | Admin | Staff |
|---|---|---|
| View events and sessions | yes | yes |
| Create, edit, delete, publish, cancel events and sessions; banners | yes | no |
| Create and edit attendees | yes | yes |
| Register, cancel and reactivate registrations | yes | yes |
| Delete records | yes (unused only) | no |
| Manage users and roles | yes | no (section hidden) |
| Assistant | yes | yes |

- One allowlist, [policy.constants.ts](src/shared/auth/policy.constants.ts), decides what AdminJS
  shows **and** what the HTTP guard accepts, so a direct request by Staff gets `403`.
- The session stores only the user ID; the user is reloaded on every request. A password reset or
  deactivation also records a cut-off, so an in-flight request cannot bring an old session back.
- Passwords use Argon2id. Login is rate limited per address, per address and account, and per
  account. Session ID and CSRF token change at sign-in; sessions expire after 8 idle or 24 total
  hours.
- **GitHub sign-in is invite-only** (state and PKCE). The verified primary email must match an
  existing active user; no account or role is ever created. The first sign-in links the GitHub ID,
  which is trusted from then on. Changing a user's email removes the link.

## Concurrency and ACID

Isolation is `READ COMMITTED` with explicit row locks, always taken in the order
**event → session → registration** so transactions cannot deadlock each other.

| Operation | Event lock | Session lock |
|-----------|------------|--------------|
| Register, cancel, reactivate, edit a session | `FOR SHARE` | `FOR UPDATE` |
| Create a session | `FOR SHARE` | |
| Publish, cancel, edit event dates, replace banner, delete session | `FOR UPDATE` | when deleting |

Different sessions of one event register concurrently; changing event state waits for and excludes
them all.

| Property | How it is met |
|----------|---------------|
| **Atomic** | Every multi-step change is one transaction; success is logged only after commit. |
| **Consistent** | Foreign keys, unique and `CHECK` constraints, plus triggers that enforce capacity even for writes that bypass the application. |
| **Isolated** | The row locks above. Lock, statement and idle-transaction timeouts stop one request from stalling others; deadlock or timeout becomes a retryable `503`. |
| **Durable** | PostgreSQL's write-ahead log, managed by Neon in production. |

Object storage cannot join a database transaction. A new banner is uploaded, the key is swapped
under the event lock, and the old object is deleted after commit. After a failed commit the new
object is removed only once the database confirms it is unused. A failed delete leaves an orphan,
which is logged.

Trade-off: a steady stream of registrations could delay an event cancellation, because Postgres
lets new share locks join existing ones. At this scale the wait is milliseconds.

## Errors and logging

- Expected failures are `AppError`s with stable codes (`SESSION_FULL`, `ALREADY_REGISTERED`, …).
  Express turns them into `400/401/403/404/409/413/429/503`: JSON for API calls, a readable page
  for browser visits. AdminJS actions show them as notifications (AdminJS expects `200`).
- Anything else becomes a generic `500`, or `503` for a lost database. The cause is logged once and
  never sent to the client.
- Unhandled rejections and exceptions are logged and end the process cleanly.
- Pino writes JSON with a request ID (returned as `x-request-id`), method, path without query
  string, status, duration and user ID. Passwords, cookies, keys, request bodies and AI questions
  are not logged.
- `/health/live` checks the process; `/health/ready` also queries PostgreSQL with a 5 s limit.

## AI assistant

**Help with this form** on create, edit and view pages. The prompt contains the form's field
definitions and rules ([field-metadata.ts](src/features/ai-assistant/field-metadata.ts), also the
source of the field tooltips), the user's role and the question. It contains no database records
and the model has no tools. Limits: 500-character question, capped answer, 10 s timeout, 5 requests
per user per minute, a daily budget stored in PostgreSQL, no retries. Answers render as plain text.

**Gemini's free tier may use prompts to improve Google's products**, so the panel asks users not to
include personal data.

## Deployment

Free plans only: Render (app), Neon (PostgreSQL and object storage), Gemini (assistant), GitHub.
**Do not add a payment method or enable billing anywhere.**

1. Push this repository to a public GitHub repository.
2. **Neon:** create a project in AWS Frankfurt (`eu-central-1`). Copy the *direct* connection
   string. Under Object Storage create a private bucket and S3 credentials with read and write
   scope; note the S3 endpoint.
3. **Gemini:** create an API key in Google AI Studio in a project without billing.
4. On your machine, create `.env.production` (git-ignored) with `DATABASE_URL`, the `S3_*` values,
   a random `SESSION_SECRET` and `SEED_*` emails and strong passwords. Then:
   ```bash
   pnpm build
   node --env-file=.env.production dist/infrastructure/database/migrate.js
   node --env-file=.env.production dist/infrastructure/database/seeds/seed.js
   ```
5. **Render:** *New → Blueprint*, select the repository ([render.yaml](render.yaml)). Enter the
   secrets it asks for, then *Manual Deploy*.
6. **GitHub sign-in (optional):** GitHub → Settings → Developer settings → OAuth Apps. Callback URL
   `https://<service>.onrender.com/admin/auth/github/callback`. Put the client ID and secret in
   Render.
7. Check `/health/ready`, sign in, upload a banner and ask the assistant a question.

For later releases: run the migration command, then deploy. The seed refuses to overwrite data;
resetting a remote database needs both `--reset` and `ALLOW_DESTRUCTIVE_RESET=true`.

### Cost and free-tier limits

| Service | Plan | Monthly cost |
|---------|------|--------------|
| Render web service | Free | €0 |
| Neon PostgreSQL and Object Storage | Free | €0 |
| Gemini API | Free tier | €0 |
| GitHub repository, Actions and OAuth app (public) | Free | €0 |
| **Total** | | **€0** |

Limits change; check each dashboard.

- Render spins the service down after 15 idle minutes (first request then takes about a minute),
  has 512 MB RAM and 0.1 CPU, an ephemeral disk and monthly instance-hour and bandwidth caps.
- Neon suspends idle databases, and caps storage, compute hours and egress. Exhausting egress
  suspends the project until the next month. If Neon Object Storage is a problem, Supabase
  Storage works by changing only the `S3_*` variables.
- Gemini's free quota is small. When it runs out the assistant says so; everything else works.

Measured locally with the full demo data: about 100 MB of memory and 26 MB of database, and every
admin list, search and count query under 25 ms. No extra indexes were needed.

## Known limitations

- CSP allows inline scripts and styles because AdminJS needs them.
- `pnpm audit` reports advisories in packages that AdminJS depends on (among them `tinymce`,
  `react-router`, `i18next`, `uuid`). Much of that code ships inside AdminJS's prebuilt browser
  bundle, where a version override changes nothing, and I did not force major upgrades onto the
  rest. This app uses no rich-text fields, the source of the `tinymce` and `tiptap` advisories.
- AdminJS's parser is `formidable` 1.x, which is old; it only receives small, file-free forms here.
- Rate limits are in memory: right for one instance, reset on restart. The per-account login limit
  means someone can deliberately lock an account out for 15 minutes.
- Logout is a `GET` link in AdminJS, protected by the `Sec-Fetch-Site` header rather than a token.
- The inline editor saves each session row separately from the event form, and does not delete
  sessions (use the session page).
- Orphaned storage objects are possible after a failed delete.
- AdminJS business errors return HTTP `200` with an error notification.
- Times are stored in UTC and shown in the browser's time zone.

## Deliberately skipped

Public registration site, payments, email, waitlists, multi-tenancy, password self-service,
Prometheus metrics, Redis, queues and analytics. None is needed to show the rules, roles and
concurrency this assignment is about.

## With more time

- An audit log of who changed what.
- A scheduled sweep for orphaned banner objects.
- Replace or upgrade the AdminJS upload parser, and tighten CSP with nonces.
- Self-service password change and a way to see and revoke active sessions.

## Assignment checklist

| Requirement | Where it stands |
|-------------|-----------------|
| Related models, FK, many-to-many, image field | Done |
| Real business logic, with tests | Done |
| Large seed data with reset command | Done |
| Hashed passwords, secure sessions, two roles that gate the UI | Done |
| Third-party OAuth (bonus) | GitHub, invite-only; tested with a fake provider |
| CSRF, input validation, upload limits, no secrets committed | Done |
| Customised lists, filters, search, inline editing, custom actions | Done |
| AI support chat grounded in form definitions (bonus) | Built; tested with a fake provider |
| Managed database and object storage, live HTTPS URL, public repository | **Pending deployment** |
