import {
  type ActionContext,
  type ActionRequest,
  type CurrentAdmin,
  ValidationError,
} from 'adminjs';
import { ACTION, ROLES } from '../../shared/auth/policy.constants.js';
import type { CurrentUser, Role } from '../../shared/auth/policy.types.js';
import { HTTP_STATUS } from '../../shared/constants/http.constants.js';
import { toAppError } from '../../shared/errors/postgres.js';
import type { Logger } from '../../shared/observability/logger.js';
import type { Context } from '../../shared/types/context.types.js';
import { NULL_MARKER } from '../admin.constants.js';
import type { AdminDependencies } from '../admin.types.js';

/** The Express response; its locals carry the request-scoped logger. */
export type ResponseWithLog = { locals?: { log?: Logger } };

export function currentUser(currentAdmin: CurrentAdmin | undefined): CurrentUser {
  const role = currentAdmin?.role as Role;

  if (!currentAdmin || !ROLES.includes(role)) {
    throw new Error('An admin action ran without an authenticated user');
  }

  return { id: String(currentAdmin.id), email: currentAdmin.email, role };
}

export function payloadOf(request: ActionRequest): Record<string, unknown> {
  const entries = Object.entries(request.payload ?? {}).map(([key, value]) => [
    key,
    value === NULL_MARKER ? '' : value,
  ]);

  return Object.fromEntries(entries);
}

function propertyErrors(fields: Record<string, string>) {
  const entries = Object.entries(fields).map(([field, message]) => {
    const error = new ValidationError({ [field]: { message } }).propertyErrors[field];

    return [field, error ?? { message }];
  });

  return Object.fromEntries(entries);
}

export function createActionSupport({ db, log }: AdminDependencies) {
  const contextFor = (response: ResponseWithLog): Context => ({
    db,
    log: response.locals?.log ?? log,
  });

  /** Translates any failure into an AdminJS notification; only unexpected ones are logged. */
  const failure = (context: Context, error: unknown) => {
    const appError = toAppError(error);

    if (appError.status >= HTTP_STATUS.INTERNAL_SERVER_ERROR) {
      context.log.error({ err: error }, 'admin action failed');
    } else {
      context.log.debug({ code: appError.code }, 'admin action rejected');
    }

    return {
      appError,
      notice: { message: appError.message, type: 'error' as const },
      errors: propertyErrors(appError.fields),
    };
  };

  /** Runs after a commit, so a failure here must not make the change look unsuccessful. */
  const recordJson = async (ctx: Context, context: ActionContext, recordId: string) => {
    try {
      const record = await context.resource.findOne(recordId, context);

      if (record) {
        return record.toJSON(context.currentAdmin);
      }
    } catch (error) {
      ctx.log.warn({ err: error }, 'could not reload a saved record');
    }

    return context.record?.toJSON(context.currentAdmin);
  };

  const listUrl = (context: ActionContext) => {
    const resourceId = context.resource.id();

    return context.h.resourceActionUrl({ resourceId, actionName: ACTION.list });
  };

  const showUrl = (context: ActionContext, recordId: string) => {
    const resourceId = context.resource.id();

    return context.h.recordActionUrl({ resourceId, recordId, actionName: ACTION.show });
  };

  return { contextFor, failure, recordJson, listUrl, showUrl };
}

export type ActionSupport = ReturnType<typeof createActionSupport>;
