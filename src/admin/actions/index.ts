import type { AdminDependencies } from '../admin.types.js';
import { createActionSupport } from './action-context.js';
import { bulkHandler } from './bulk-handler.js';
import { createHandler } from './create-handler.js';
import { recordHandler } from './record-handler.js';
import { removeHandler } from './remove-handler.js';

export function createActionHelpers(dependencies: AdminDependencies) {
  const support = createActionSupport(dependencies);

  return {
    create: createHandler(support),
    record: recordHandler(support),
    remove: removeHandler(support),
    bulk: bulkHandler(support),
  };
}

export type ActionHelpers = ReturnType<typeof createActionHelpers>;
