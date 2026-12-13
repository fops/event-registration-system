import type { ActionHandler, ActionResponse } from 'adminjs';
import type { Context } from '../../shared/types/context.types.js';
import { type ActionSupport, payloadOf } from './action-context.js';

type CreateService = (ctx: Context, input: Record<string, unknown>) => Promise<string>;

/** Handler for a "new" form. */
export function createHandler(support: ActionSupport) {
  return (run: CreateService): ActionHandler<ActionResponse> =>
    async (request, response, context) => {
      const ctx = support.contextFor(response);
      const input = payloadOf(request);

      try {
        const id = await run(ctx, input);

        return {
          record: await support.recordJson(ctx, context, id),
          redirectUrl: support.showUrl(context, id),
          notice: { message: 'Created', type: 'success' },
        };
      } catch (error) {
        const { notice, errors } = support.failure(ctx, error);

        return { record: { params: input, populated: {}, errors }, notice };
      }
    };
}
