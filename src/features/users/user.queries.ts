import type { Knex } from 'knex';
import { firstRow } from '../../infrastructure/database/first-row.js';
import { ROLE } from '../../shared/auth/policy.constants.js';
import { TABLES } from '../../shared/constants/database.constants.js';
import type { UserRow } from './user.types.js';

const users = (db: Knex) => db<UserRow>(TABLES.users);

export async function findActiveUserByEmail(db: Knex, email: string): Promise<UserRow | undefined> {
  const user = await users(db).where({ email, is_active: true }).first();

  return user;
}

export async function findUserById(db: Knex, id: string): Promise<UserRow | undefined> {
  const user = await users(db).where({ id }).first();

  return user;
}

export async function findActiveUserById(db: Knex, id: string): Promise<UserRow | undefined> {
  const user = await users(db).where({ id, is_active: true }).first();

  return user;
}

export async function findActiveUserByGithubId(
  db: Knex,
  githubId: string,
): Promise<UserRow | undefined> {
  const user = await users(db).where({ github_id: githubId, is_active: true }).first();

  return user;
}

/** Frees a GitHub identity held by a deactivated account, which cannot sign in with it. */
export async function releaseGithubId(db: Knex, githubId: string): Promise<void> {
  await users(db)
    .where({ github_id: githubId, is_active: false })
    .update({ github_id: null, updated_at: db.fn.now() });
}

/** Links only an account that has no GitHub identity yet; returns whether it did. */
export async function linkGithubId(db: Knex, id: string, githubId: string): Promise<boolean> {
  const linked = await users(db)
    .where({ id })
    .whereNull('github_id')
    .update({ github_id: githubId, updated_at: db.fn.now() });

  return linked > 0;
}

export async function lockActiveAdminIds(trx: Knex.Transaction): Promise<string[]> {
  const admins = await users(trx)
    .where({ role: ROLE.admin, is_active: true })
    .orderBy('id')
    .forUpdate()
    .select('id');

  return admins.map((admin) => admin.id);
}

export async function insertUser(db: Knex, values: Partial<UserRow>): Promise<string> {
  const rows = await users(db).insert(values).returning('id');

  return firstRow(rows).id;
}

export async function updateUserById(
  db: Knex,
  id: string,
  values: Partial<UserRow>,
): Promise<number> {
  const changed = await users(db)
    .where({ id })
    .update({ ...values, updated_at: db.fn.now() });

  return changed;
}

export async function setSessionsValidAfter(db: Knex, id: string, cutOff: Date): Promise<void> {
  await users(db).where({ id }).update({ sessions_valid_after: cutOff });
}
