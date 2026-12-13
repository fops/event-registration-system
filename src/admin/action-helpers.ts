import {
  type ActionContext,
  type ActionHandler,
  type ActionRequest,
  type ActionResponse,
  type CurrentAdmin,
  ValidationError,
} from 'adminjs';
import type { Database } from '../infrastructure/database/connection.js';
import type { CurrentUser } from '../shared/auth/policy.js';
import type { Context } from '../shared/context.js';
import { toAppError } from '../shared/errors/postgres.js';
import type { Logger } from '../shared/observability/logger.js';

export type AdminDependencies = { db: Database; log: Logger };

/** AdminJS sends this marker for empty form values. */
const NULL_MARKER = '__FORM_VALUE_NULL__';

export function currentUser(currentAdmin: CurrentAdmin | undefined): CurrentUser {
  const role = currentAdmin?.role;
  if (!currentAdmin || (role !== 'admin' && role !== 'staff')) {
    throw new Error('An admin action ran without an authenticated user');
  }
  return { id: String(currentAdmin.id), email: currentAdmin.email, role };
}

export function payloadOf(request: ActionRequest): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(request.payload ?? {}).map(([key, value]) => [
      key,
      value === NULL_MARKER ? '' : value,
    ]),
  );
}

export function createActionHelpers({ db, log }: AdminDependencies) {
  // `response` is the Express response; its locals carry the request-scoped logger.
  const contextFor = (response: { locals?: { log?: Logger } }): Context => ({
    db,
    log: response.locals?.log ?? log,
  });

  /** Translates any failure into an AdminJS notification; only unexpected ones are logged. */
  const failure = (context: Context, error: unknown) => {
    const appError = toAppError(error);
    if (appError.status >= 500) context.log.error({ err: error }, 'admin action failed');
    else context.log.debug({ code: appError.code }, 'admin action rejected');
    return {
      appError,
      notice: { message: appError.message, type: 'error' as const },
      errors: Object.fromEntries(
        Object.entries(appError.fields).map(([field, message]) => [
          field,
          new ValidationError({ [field]: { message } }).propertyErrors[field] ?? { message },
        ]),
      ),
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

  const listUrl = (context: ActionContext) =>
    context.h.resourceActionUrl({ resourceId: context.resource.id(), actionName: 'list' });

  const showUrl = (context: ActionContext, recordId: string) =>
    context.h.recordActionUrl({
      resourceId: context.resource.id(),
      recordId,
      actionName: 'show',
    });

  /** Handler for a "new" form. */
  const create =
    (
      run: (ctx: Context, input: Record<string, unknown>) => Promise<string>,
    ): ActionHandler<ActionResponse> =>
    async (request, response, context) => {
      const ctx = contextFor(response);
      const input = payloadOf(request);
      try {
        const id = await run(ctx, input);
        return {
          record: await recordJson(ctx, context, id),
          redirectUrl: showUrl(context, id),
          notice: { message: 'Created', type: 'success' },
        };
      } catch (error) {
        const { notice, errors } = failure(ctx, error);
        return { record: { params: input, populated: {}, errors }, notice };
      }
    };

  /** Handler for actions on one record. It only changes anything on POST. */
  const record =
    (
      run: (
        ctx: Context,
        recordId: string,
        input: Record<string, unknown>,
        context: ActionContext,
      ) => Promise<unknown>,
      success: string,
      options: { isForm?: boolean } = {},
    ): ActionHandler<ActionResponse> =>
    async (request, response, context) => {
      const current = context.record?.toJSON(context.currentAdmin);
      if (request.method !== 'post') return { record: current };

      const ctx = contextFor(response);
      const recordId = String(context.record?.id());
      const input = payloadOf(request);
      try {
        await run(ctx, recordId, input, context);
        return {
          record: await recordJson(ctx, context, recordId),
          redirectUrl: showUrl(context, recordId),
          notice: { message: success, type: 'success' },
        };
      } catch (error) {
        const { notice, errors } = failure(ctx, error);
        const params = options.isForm ? { ...current?.params, ...input } : current?.params;
        return { record: { ...current, params, errors }, notice };
      }
    };

  const remove =
    (run: (ctx: Context, recordId: string) => Promise<unknown>): ActionHandler<ActionResponse> =>
    async (request, response, context) => {
      const current = context.record?.toJSON(context.currentAdmin);
      if (request.method !== 'post') return { record: current };
      const ctx = contextFor(response);
      try {
        await run(ctx, String(context.record?.id()));
        return {
          record: current,
          redirectUrl: listUrl(context),
          notice: { message: 'Deleted', type: 'success' },
        };
      } catch (error) {
        return { record: current, notice: failure(ctx, error).notice };
      }
    };

  /** Each record is processed in its own transaction, so one rejection does not undo others. */
  const bulk =
    (
      run: (ctx: Context, recordId: string) => Promise<unknown>,
      verb: string,
    ): ActionHandler<ActionResponse> =>
    async (request, response, context) => {
      const records = (context.records ?? []).map((r) => r.toJSON(context.currentAdmin));
      if (request.method !== 'post') return { records };

      const ctx = contextFor(response);
      const failures: string[] = [];
      for (const { id } of records) {
        try {
          await run(ctx, String(id));
        } catch (error) {
          failures.push(failure(ctx, error).appError.message);
        }
      }
      const done = records.length - failures.length;
      const summary = `${verb} ${done} of ${records.length}.`;
      return {
        records,
        redirectUrl: listUrl(context),
        notice: {
          message: [summary, ...failures.slice(0, 5)].join(' '),
          type: failures.length ? 'error' : 'success',
        },
      };
    };

  return { contextFor, create, record, remove, bulk };
}

export type ActionHelpers = ReturnType<typeof createActionHelpers>;
