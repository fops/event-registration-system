import type { Database } from '../../../infrastructure/database/connection.js';
import type { CurrentUser } from '../../../shared/auth/policy.types.js';
import type { Context } from '../../../shared/types/context.types.js';
import {
  findActiveUserByEmail,
  findActiveUserByGithubId,
  linkGithubId,
  releaseGithubId,
} from '../../users/user.queries.js';
import type { UserRow } from '../../users/user.types.js';
import type { GithubIdentity } from './github.types.js';

function asCurrentUser(user: UserRow): CurrentUser {
  return { id: user.id, email: user.email, role: user.role };
}

/** The same person may be invited again under a new email after being deactivated. */
async function moveGithubId(db: Database, userId: string, githubId: string): Promise<boolean> {
  const linked = await db.transaction(async (trx) => {
    await releaseGithubId(trx, githubId);

    return linkGithubId(trx, userId, githubId);
  });

  return linked;
}

/**
 * Invite-only: GitHub proves who someone is, it never creates an account or grants a role. The
 * first sign-in links the GitHub id to the invited email; afterwards only the id is trusted, so
 * an email address that changes hands cannot take the account over.
 */
export async function signInWithGithub(
  { db, log }: Context,
  identity: GithubIdentity,
): Promise<CurrentUser | null> {
  const linked = await findActiveUserByGithubId(db, identity.id);

  if (linked) {
    return asCurrentUser(linked);
  }

  if (!identity.verifiedEmail) {
    log.warn('GitHub sign-in without a verified email');

    return null;
  }

  const invited = await findActiveUserByEmail(db, identity.verifiedEmail);

  if (!invited || invited.github_id || !(await moveGithubId(db, invited.id, identity.id))) {
    log.warn('GitHub sign-in refused');

    return null;
  }

  log.info({ userId: invited.id }, 'GitHub account linked');

  return asCurrentUser(invited);
}
