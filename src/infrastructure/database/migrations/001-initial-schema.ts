import type { Knex } from 'knex';

const STATEMENTS = [
  `CREATE TABLE users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email text NOT NULL UNIQUE CHECK (email = lower(btrim(email))),
    password_hash text NOT NULL,
    role text NOT NULL CHECK (role IN ('admin', 'staff')),
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 200),
    description text NOT NULL DEFAULT '',
    location text NOT NULL CHECK (length(btrim(location)) BETWEEN 1 AND 200),
    starts_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL,
    status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'cancelled')),
    banner_key text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT events_time_order CHECK (ends_at > starts_at)
  )`,
  'CREATE INDEX events_starts_at_index ON events (starts_at)',
  'CREATE INDEX events_status_starts_at_index ON events (status, starts_at)',
  `CREATE TABLE sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id uuid NOT NULL REFERENCES events (id) ON DELETE RESTRICT,
    title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
    description text NOT NULL DEFAULT '',
    starts_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL,
    capacity integer NOT NULL CHECK (capacity > 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT sessions_time_order CHECK (ends_at > starts_at)
  )`,
  'CREATE INDEX sessions_event_id_starts_at_index ON sessions (event_id, starts_at)',
  'CREATE INDEX sessions_starts_at_index ON sessions (starts_at)',
  `CREATE TABLE attendees (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    first_name text NOT NULL CHECK (length(btrim(first_name)) BETWEEN 1 AND 100),
    last_name text NOT NULL CHECK (length(btrim(last_name)) BETWEEN 1 AND 100),
    full_name text GENERATED ALWAYS AS (first_name || ' ' || last_name) STORED,
    email text NOT NULL UNIQUE CHECK (email = lower(btrim(email))),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE registrations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id uuid NOT NULL REFERENCES sessions (id) ON DELETE RESTRICT,
    attendee_id uuid NOT NULL REFERENCES attendees (id) ON DELETE RESTRICT,
    status text NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
    registered_at timestamptz NOT NULL DEFAULT now(),
    cancelled_at timestamptz,
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT registrations_session_attendee_unique UNIQUE (session_id, attendee_id),
    CONSTRAINT registrations_cancellation_consistent
      CHECK ((status = 'cancelled') = (cancelled_at IS NOT NULL))
  )`,
  'CREATE INDEX registrations_attendee_id_index ON registrations (attendee_id)',
  'CREATE INDEX registrations_registered_at_index ON registrations (registered_at)',
  `CREATE TABLE user_sessions (
    sid text PRIMARY KEY,
    sess jsonb NOT NULL,
    expires_at timestamptz NOT NULL
  )`,
  'CREATE INDEX user_sessions_expires_at_index ON user_sessions (expires_at)',
  `CREATE TABLE ai_usage (
    day date PRIMARY KEY,
    request_count integer NOT NULL CHECK (request_count >= 0)
  )`,
];

export async function up(db: Knex): Promise<void> {
  for (const statement of STATEMENTS) {
    await db.raw(statement);
  }
}

export async function down(db: Knex): Promise<void> {
  for (const table of [
    'ai_usage',
    'user_sessions',
    'registrations',
    'attendees',
    'sessions',
    'events',
    'users',
  ]) {
    await db.schema.dropTable(table);
  }
}
