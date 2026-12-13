# Event Registration

An admin application for events, their sessions, attendees and seat-limited registrations.
AdminJS generates the interface; business rules live in small use-case modules and hold up
under concurrent requests.

- **Live URL:** not deployed yet. See [Deployment](#deployment).
- **Reviewer login (deployed):** provisioned at deploy time, not stored in this repository.

## Quick start

Needs Docker Engine with Compose. No cloud account or API key.

```bash
docker compose up --build -d                  # app, PostgreSQL, S3-compatible storage
docker compose exec app pnpm db:seed          # demo data
```

Open <http://localhost:3000/admin>. These demo accounts work **only against a local database**:

| Role  | Email              | Password               |
|-------|--------------------|------------------------|
| Admin | admin@example.test | `Admin-demo-pass-2026` |
| Staff | staff@example.test | `Staff-demo-pass-2026` |

| Task                  | Command                                         |
|-----------------------|-------------------------------------------------|
| Logs                  | `docker compose logs -f app`                    |
| Migrations            | `docker compose exec app pnpm db:migrate` (also run automatically by the one-shot `setup` service) |
| Replace demo data     | `docker compose exec app pnpm db:seed --reset`  |
| Stop                  | `docker compose down`                           |
| Delete all local data | `docker compose down -v`                        |

To enable the assistant locally, set `GEMINI_API_KEY` in your shell before `docker compose up`.

## Local development

Node 24 and pnpm 10.

```bash
cp .env.example .env
docker compose up -d db storage
pnpm install
pnpm build            # the db:* and storage:init scripts run the compiled output
pnpm storage:init
pnpm db:migrate
pnpm db:seed
pnpm dev              # http://localhost:3000/admin, reloads on change
```

### Tests

```bash
docker compose up -d db
pnpm test             # rebuilds the events_test database on every run
pnpm lint && pnpm typecheck
```

`db` creates `events_test` on first start. Tests use real PostgreSQL for locking and constraints;
only object storage and the AI provider are faked.

| File                    | Covers |
|-------------------------|--------|
| `unit/policies.test.ts` | Status transitions, role policy, input allowlisting, image detection, configuration |
| `registration.test.ts`  | Registration, capacity, status transitions, date rules, database constraints |
| `concurrency.test.ts`   | 30 requests for 5 seats, duplicates, cancel/capacity/event races |
| `security.test.ts`      | Authentication, roles, direct API calls, CSRF, uploads, sessions |
| `failures.test.ts`      | Storage and database failures, AI timeout, quota and budget |
| `admin-lists.test.ts`   | Search, filters, computed columns |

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
| `AI_MODEL` | | `gemini-3.5-flash-lite` | |
| `AI_DAILY_BUDGET` | | `200` | Application-wide, per UTC day |
| `AI_TIMEOUT_MS` | | `10000` | |
| `SEED_ADMIN_EMAIL/PASSWORD`, `SEED_STAFF_EMAIL/PASSWORD` | remote seeding | | |

## Why this stack

| Choice | Reason | What it costs |
|--------|--------|---------------|
| **AdminJS** instead of a custom frontend | The task is an admin panel. Lists, filters, pagination and forms are generated; only the inline editor, banner upload, confirm screens and help panel are custom components. | Heavy bundle, inline scripts that weaken CSP, awkward extension points (below). |
| **Knex** instead of an ORM | The hard part is locking. `FOR SHARE`, `FOR UPDATE` and transaction scope are visible in the code. It is also what the official AdminJS SQL adapter uses. | Row types are declared by hand. |
| **Express + TypeScript** | What AdminJS supports best. | |
| **PostgreSQL locking** instead of distributed locks | The invariants live in one database, so the database is the right arbiter. No Redis to run or fail. | Event-wide operations briefly block that event's registrations. |
| **Vertical slices** instead of layers | A rule, its validation and its queries sit in one folder, so a change or a review touches one place. | Some small repetition between slices. |
| **Pino logs** instead of a monitoring stack | Request IDs plus the host's log viewer answer the questions this app will raise. | No dashboards or alerts. |

### Working around AdminJS

- Its SQL adapter can write to any column. It is subclassed to be **read-only**, to filter and sort
  only allowlisted columns, and to never load `password_hash`
  ([guarded-resource.ts](src/admin/guarded-resource.ts)). All writes go through use cases.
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
  features/     events, sessions, attendees, registrations, auth, users, ai-assistant
  admin/        AdminJS resources and React components (thin: they call features)
  infrastructure/ database, migrations, seed, object storage
  shared/       errors, validation, middleware, logging, role policy
```

A use case is a function `(context, input)` that validates with Zod, locks, checks rules and
writes. It knows nothing about HTTP or AdminJS. There are no repositories, service classes or
dependency injection containers.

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
    }
```

`registrations` is unique on `(session_id, attendee_id)`. Foreign keys are `ON DELETE RESTRICT`.
The schema is defined only by [migrations](src/infrastructure/database/migrations).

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

## Permissions

| | Admin | Staff |
|---|---|---|
| View events and sessions | yes | yes |
| Create, edit, delete, publish, cancel events and sessions; banners | yes | no |
| Create and edit attendees | yes | yes |
| Register, cancel and reactivate registrations | yes | yes |
| Delete records | yes (unused only) | no |
| Manage users and roles | yes | no (section hidden) |
| Assistant | yes | yes |

One allowlist, [policy.ts](src/shared/auth/policy.ts), decides what AdminJS shows **and** what the
HTTP guard accepts, so a direct API call by Staff gets `403`. The session stores only the user ID;
the user is reloaded on every request, so deactivation and demotion apply immediately.

## Concurrency

Isolation is `READ COMMITTED` with explicit row locks, always taken in the order
**event → session → registration** so transactions cannot deadlock each other.

| Operation | Event lock | Session lock |
|-----------|------------|--------------|
| Register, cancel, reactivate, edit a session | `FOR SHARE` | `FOR UPDATE` |
| Create a session | `FOR SHARE` | |
| Publish, cancel, edit event dates, replace banner, delete session | `FOR UPDATE` | session lock when deleting |

- The session lock serialises the "count seats, then insert" step.
- Different sessions of one event still register concurrently, because `FOR SHARE` locks coexist.
- Changing event state takes `FOR UPDATE`, which waits for and then excludes all of them.
- The unique constraint backs up the duplicate check. Nothing is retried automatically.

Trade-off: a steady stream of registrations could delay an event cancellation, because Postgres
lets new share locks join existing ones. At this scale the wait is milliseconds. A capacity
trigger in the database would protect against writes that skip the application; it was left out
to keep the rules in one place.

### Banner replacement

Upload the new object, swap the key under the event lock, then delete the old object after commit.
If the database update fails, the new object is removed. The lock means concurrent replacements
cannot delete each other's current file. A failed delete leaves an **orphaned object**, which is
logged; there is no background cleanup.

## Errors and logging

- Expected failures are `AppError`s with stable codes (`SESSION_FULL`, `ALREADY_REGISTERED`, …).
  Express turns them into `400/401/403/404/409/413/429/503`; AdminJS actions show them as
  notifications (AdminJS expects `200` for those).
- Anything else becomes a generic `500` (or `503` for a lost database connection). Details and the
  original cause are logged once, never sent to the client.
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
6. Check `/health/ready`, sign in, upload a banner and ask the assistant a question.

For later releases: run the migration command, then deploy. The seed refuses to overwrite data;
resetting a remote database needs both `--reset` and `ALLOW_DESTRUCTIVE_RESET=true`.

### Cost and free-tier limits

| Service | Plan | Monthly cost |
|---------|------|--------------|
| Render web service | Free | €0 |
| Neon PostgreSQL and Object Storage | Free | €0 |
| Gemini API | Free tier | €0 |
| GitHub repository and Actions (public) | Free | €0 |
| **Total** | | **€0** |

Limits change; check each dashboard.

- Render spins the service down after 15 idle minutes (first request then takes about a minute),
  has 512 MB RAM and 0.1 CPU, an ephemeral disk and monthly instance-hour and bandwidth caps.
- Neon suspends idle databases, and caps storage, compute hours and egress. Exhausting egress
  suspends the project until the next month. If Neon Object Storage is a problem, Supabase
  Storage works by changing only the `S3_*` variables.
- Gemini's free quota is small. When it runs out the assistant says so; everything else works.

## Known limitations

- CSP allows inline scripts and styles because AdminJS needs them.
- Rate limits are in memory, which suits one instance and resets on restart.
- AdminJS's parser is `formidable` 1.x, which is old; it only receives small, file-free forms here.
- Logout is a `GET` link in AdminJS, protected by the `Sec-Fetch-Site` header rather than a token.
- The inline editor saves each session row separately from the event form, and does not delete
  sessions (use the session page).
- Orphaned storage objects are possible after a failed delete.
- AdminJS business errors return HTTP `200` with an error notification.
- Times are stored in UTC and shown in the browser's time zone.

## Deliberately skipped

Public registration site, payments, email, waitlists, multi-tenancy, OAuth, password self-service,
Prometheus metrics, Redis, queues and analytics. None is needed to show the rules, roles and
concurrency this assignment is about.

## With more time

- Browser tests for the custom components, which are currently checked by hand.
- A database trigger as a second guard on capacity.
- OAuth sign-in for pre-invited users only, mapped to an existing role.
- An audit log of who changed what.
- A scheduled sweep for orphaned banner objects.
- Replace or upgrade the AdminJS upload parser, and tighten CSP with nonces.
