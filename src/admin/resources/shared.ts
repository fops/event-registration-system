import type { Action, ActionResponse, PropertyOptions, RecordJSON } from 'adminjs';
import { AI_LIMITS } from '../../features/ai-assistant/ai.constants.js';
import { RESOURCE_METADATA } from '../../features/ai-assistant/field-metadata.js';
import { ACTION } from '../../shared/auth/policy.constants.js';
import { can } from '../../shared/auth/policy.js';
import type { ResourceId } from '../../shared/auth/policy.types.js';
import { currentUser } from '../actions/action-context.js';
import { ADMIN_PATHS, PAGE_SIZE } from '../admin.constants.js';
import type { AssistantProps, RelatedProps } from '../admin.types.js';
import type { Components } from '../components.js';

/** Role check shared with the HTTP guard, so hidden and forbidden always agree. */
export function allowed(
  resource: ResourceId,
  action: string,
): Action<ActionResponse>['isAccessible'] {
  return ({ currentAdmin }) => {
    const { role } = currentUser(currentAdmin);

    return can(role, resource, action);
  };
}

/** Read actions, plus the generic bulk delete that would bypass the services. */
export function baseActions(resource: ResourceId) {
  return {
    [ACTION.list]: { isAccessible: allowed(resource, ACTION.list) },
    [ACTION.show]: { isAccessible: allowed(resource, ACTION.show) },
    [ACTION.search]: { isAccessible: allowed(resource, ACTION.search) },
    [ACTION.bulkDelete]: { isAccessible: false, isVisible: false },
  };
}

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

/** A status column drawn as a coloured tag. */
export function statusProperty(components: Components, values: readonly string[]): PropertyOptions {
  return {
    availableValues: choices(values),
    components: { list: components.StatusBadge, show: components.StatusBadge },
  };
}

/** A dropdown of another resource whose options carry a status tag. */
export function taggedReference(components: Components): PropertyOptions {
  return { components: { edit: components.ReferenceEdit, filter: components.ReferenceFilter } };
}

export function assistantProperty(components: Components, resource: ResourceId): PropertyOptions {
  const custom: AssistantProps = {
    resource,
    endpoint: `${ADMIN_PATHS.root}${ADMIN_PATHS.assistantApi}`,
    maxLength: AI_LIMITS.questionLength,
  };

  return {
    type: 'string',
    components: { edit: components.AssistantPanel, show: components.AssistantPanel },
    custom,
  };
}

export function registrationsProperty(
  components: Components,
  options: Pick<RelatedProps, 'title' | 'filterBy'>,
): PropertyOptions {
  const custom: RelatedProps = {
    ...options,
    resource: 'registrations',
    resourceUrl: `${ADMIN_PATHS.resources}/registrations`,
    pageSize: PAGE_SIZE.relatedRecords,
  };

  return { type: 'string', components: { show: components.RelatedRegistrations }, custom };
}

export function choices(values: readonly string[]) {
  return values.map((value) => ({ value, label: value }));
}

/** Adds computed columns to every record of a list or show response with one batch query. */
export function withComputed(
  compute: (ids: string[]) => Promise<Map<string, Record<string, unknown>>>,
) {
  return async (response: ActionResponse) => {
    const single = response.record ? [response.record] : [];
    const records: RecordJSON[] = response.records ?? single;
    const computed = await compute(records.map((record) => String(record.id)));

    for (const record of records) {
      Object.assign(record.params, computed.get(String(record.id)));
    }

    return response;
  };
}
