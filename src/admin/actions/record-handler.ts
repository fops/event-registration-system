import type { ActionContext, ActionHandler, ActionResponse } from 'adminjs';
import type { Context } from '../../shared/types/context.types.js';
import { type ActionSupport, payloadOf } from './action-context.js';

type RecordService = (
  ctx: Context,
  recordId: string,
  input: Record<string, unknown>,
  context: ActionContext,
) => Promise<unknown>;

/** Handler for actions on one record. It only changes anything on POST. */
export function recordHandler(support: ActionSupport) {
  return (
    run: RecordService,
    success: string,
    options: { isForm?: boolean } = {},
  ): ActionHandler<ActionResponse> =>
    async (request, response, context) => {
      const current = context.record?.toJSON(context.currentAdmin);

      if (request.method !== 'post') {
        return { record: current };
      }

      const ctx = support.contextFor(response);
      const recordId = String(context.record?.id());
      const input = payloadOf(request);

      try {
        await run(ctx, recordId, input, context);

        return {
          record: await support.recordJson(ctx, context, recordId),
          redirectUrl: support.showUrl(context, recordId),
          notice: { message: success, type: 'success' },
        };
      } catch (error) {
        const { notice, errors } = support.failure(ctx, error);
        // A rejected form keeps what the user typed.
        const params = options.isForm ? { ...current?.params, ...input } : current?.params;

        return { record: { ...current, params, errors }, notice };
      }
    };
}
