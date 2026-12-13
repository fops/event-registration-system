import type { ActionHandler, ActionResponse, RecordJSON } from 'adminjs';
import type { Context } from '../../shared/types/context.types.js';
import { BULK_FAILURES_SHOWN } from '../admin.constants.js';
import type { ActionSupport } from './action-context.js';

type ItemService = (ctx: Context, recordId: string) => Promise<unknown>;

async function runEach(
  support: ActionSupport,
  ctx: Context,
  records: RecordJSON[],
  run: ItemService,
): Promise<string[]> {
  const failures: string[] = [];

  // One at a time, each in its own transaction, so one rejection does not undo the others.
  for (const { id } of records) {
    try {
      await run(ctx, String(id));
    } catch (error) {
      failures.push(support.failure(ctx, error).appError.message);
    }
  }

  return failures;
}

export function bulkHandler(support: ActionSupport) {
  return (run: ItemService, verb: string): ActionHandler<ActionResponse> =>
    async (request, response, context) => {
      const records = (context.records ?? []).map((r) => r.toJSON(context.currentAdmin));

      if (request.method !== 'post') {
        return { records };
      }

      const ctx = support.contextFor(response);
      const failures = await runEach(support, ctx, records, run);
      const summary = `${verb} ${records.length - failures.length} of ${records.length}.`;
      const message = [summary, ...failures.slice(0, BULK_FAILURES_SHOWN)].join(' ');

      return {
        records,
        redirectUrl: support.listUrl(context),
        notice: { message, type: failures.length ? 'error' : 'success' },
      };
    };
}
