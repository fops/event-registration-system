import type { ActionHandler, ActionResponse } from 'adminjs';
import type { Context } from '../../shared/types/context.types.js';
import type { ActionSupport } from './action-context.js';

type RemoveService = (ctx: Context, recordId: string) => Promise<unknown>;

export function removeHandler(support: ActionSupport) {
  return (run: RemoveService): ActionHandler<ActionResponse> =>
    async (request, response, context) => {
      const current = context.record?.toJSON(context.currentAdmin);

      if (request.method !== 'post') {
        return { record: current };
      }

      const ctx = support.contextFor(response);

      try {
        await run(ctx, String(context.record?.id()));

        return {
          record: current,
          redirectUrl: support.listUrl(context),
          notice: { message: 'Deleted', type: 'success' },
        };
      } catch (error) {
        return { record: current, notice: support.failure(ctx, error).notice };
      }
    };
}
