import type { Knex } from 'knex';

const STATEMENTS = [
  `ALTER TABLE users
     ADD COLUMN github_id text UNIQUE,
     ADD COLUMN sessions_valid_after timestamptz`,

  // Capacity spans many rows, so a CHECK cannot express it. The session row lock serialises
  // writers; the application already holds it, this covers writes that bypass the application.
  `CREATE FUNCTION enforce_registration_capacity() RETURNS trigger LANGUAGE plpgsql AS $$
   DECLARE
     seats integer;
   BEGIN
     IF NEW.status <> 'confirmed' THEN
       RETURN NEW;
     END IF;
     IF TG_OP = 'UPDATE' AND OLD.status = 'confirmed' AND OLD.session_id = NEW.session_id THEN
       RETURN NEW;
     END IF;

     SELECT capacity INTO seats FROM sessions WHERE id = NEW.session_id FOR UPDATE;

     IF (SELECT count(*) FROM registrations
         WHERE session_id = NEW.session_id AND status = 'confirmed') >= seats THEN
       RAISE EXCEPTION 'session is full' USING ERRCODE = 'ER001';
     END IF;
     RETURN NEW;
   END $$`,
  `CREATE TRIGGER registrations_capacity BEFORE INSERT OR UPDATE ON registrations
     FOR EACH ROW EXECUTE FUNCTION enforce_registration_capacity()`,

  `CREATE FUNCTION enforce_session_capacity() RETURNS trigger LANGUAGE plpgsql AS $$
   BEGIN
     IF (SELECT count(*) FROM registrations
         WHERE session_id = NEW.id AND status = 'confirmed') > NEW.capacity THEN
       RAISE EXCEPTION 'capacity below confirmed registrations' USING ERRCODE = 'ER002';
     END IF;
     RETURN NEW;
   END $$`,
  `CREATE TRIGGER sessions_capacity BEFORE UPDATE OF capacity ON sessions
     FOR EACH ROW EXECUTE FUNCTION enforce_session_capacity()`,
];

export async function up(db: Knex): Promise<void> {
  for (const statement of STATEMENTS) {
    await db.raw(statement);
  }
}

export async function down(db: Knex): Promise<void> {
  await db.raw('DROP TRIGGER sessions_capacity ON sessions');
  await db.raw('DROP TRIGGER registrations_capacity ON registrations');
  await db.raw('DROP FUNCTION enforce_session_capacity()');
  await db.raw('DROP FUNCTION enforce_registration_capacity()');
  await db.raw('ALTER TABLE users DROP COLUMN github_id, DROP COLUMN sessions_valid_after');
}
