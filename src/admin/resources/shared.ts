import type { Action, ActionResponse, PropertyOptions, RecordJSON } from 'adminjs';
import { RESOURCE_METADATA, type ResourceId } from '../../features/ai-assistant/field-metadata.js';
import type { ObjectStorage } from '../../infrastructure/storage/storage.js';
import { can } from '../../shared/auth/policy.js';
import { type ActionHelpers, type AdminDependencies, currentUser } from '../action-helpers.js';
import type { Components } from '../components.js';

export type ResourceDependencies = AdminDependencies & {
  helpers: ActionHelpers;
  components: Components;
  storage: ObjectStorage;
};

/** Role check shared with the HTTP guard, so hidden and forbidden always agree. */
export const allowed =
  (resource: ResourceId, action: string): Action<ActionResponse>['isAccessible'] =>
  ({ currentAdmin }) =>
    can(currentUser(currentAdmin).role, resource, action);

/** Read actions, plus the generic bulk delete that would bypass the use cases. */
export const baseActions = (resource: ResourceId) => ({
  list: { isAccessible: allowed(resource, 'list') },
  show: { isAccessible: allowed(resource, 'show') },
  search: { isAccessible: allowed(resource, 'search') },
  bulkDelete: { isAccessible: false, isVisible: false },
});

/** Applies the field metadata as help text, merged with any per-property options. */
export function describedProperties(
  resource: ResourceId,
  overrides: Record<string, PropertyOptions>,
): Record<string, PropertyOptions> {
  const properties: Record<string, PropertyOptions> = { ...overrides };
  for (const [name, field] of Object.entries(RESOURCE_METADATA[resource].fields)) {
    const description = [field.description, field.rules].filter(Boolean).join(' ');
    properties[name] = { ...properties[name], description };
  }
  return properties;
}

export const assistantProperty = (
  components: Components,
  resource: ResourceId,
): PropertyOptions => ({
  type: 'string',
  components: { edit: components.AssistantPanel, show: components.AssistantPanel },
  custom: { resource },
});

export const choices = (values: readonly string[]) =>
  values.map((value) => ({ value, label: value }));

/** Adds computed columns to every record of a list or show response with one batch query. */
export function withComputed(
  compute: (ids: string[]) => Promise<Map<string, Record<string, unknown>>>,
) {
  return async (response: ActionResponse) => {
    const records: RecordJSON[] = response.records ?? (response.record ? [response.record] : []);
    const computed = await compute(records.map((record) => String(record.id)));
    for (const record of records) {
      Object.assign(record.params, computed.get(String(record.id)));
    }
    return response;
  };
}
