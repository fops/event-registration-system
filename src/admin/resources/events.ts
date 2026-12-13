import type { ResourceOptions } from 'adminjs';
import { EVENT_STATUS } from '../../features/events/event.constants.js';
import { createEvent } from '../../features/events/services/create-event.js';
import { deleteEvent } from '../../features/events/services/delete-event.js';
import { updateEvent } from '../../features/events/services/update-event.js';
import { countSessionsByEvent } from '../../features/sessions/session.queries.js';
import { ACTION, RESOURCE } from '../../shared/auth/policy.constants.js';
import { NAVIGATION } from '../admin.constants.js';
import type { ResourceDependencies } from '../admin.types.js';
import { eventActions } from './event-actions.js';
import { eventProperties } from './event-properties.js';
import { allowed, baseActions, withComputed } from './shared.js';
import { EVENT_VIEWS } from './views.constants.js';

export function eventOptions(dependencies: ResourceDependencies): ResourceOptions {
  const { db, helpers, components, storage } = dependencies;
  const { record, create, remove } = helpers;
  const resource = RESOURCE.events;

  const sessionCounts = withComputed(async (ids) => {
    const counts = await countSessionsByEvent(db, ids);

    return new Map(ids.map((id) => [id, { session_count: counts.get(id) ?? 0 }]));
  });

  return {
    ...EVENT_VIEWS,
    navigation: NAVIGATION.events,
    sort: { sortBy: 'starts_at', direction: 'desc' },
    properties: eventProperties(components),
    actions: {
      ...baseActions(resource),
      ...eventActions(dependencies),
      list: { isAccessible: allowed(resource, ACTION.list), after: sessionCounts },
      show: { isAccessible: allowed(resource, ACTION.show), after: sessionCounts },
      new: {
        isAccessible: allowed(resource, ACTION.new),
        handler: create(async (ctx, input) => {
          const event = await createEvent(ctx, input);

          return event.id;
        }),
      },
      edit: {
        isAccessible: allowed(resource, ACTION.edit),
        isVisible: ({ record: r }) => r?.params.status !== EVENT_STATUS.cancelled,
        handler: record((ctx, id, input) => updateEvent(ctx, id, input), 'Saved', { isForm: true }),
      },
      delete: {
        isAccessible: allowed(resource, ACTION.delete),
        isVisible: ({ record: r }) => r?.params.status === EVENT_STATUS.draft,
        handler: remove((ctx, id) => deleteEvent(ctx, storage, id)),
      },
    },
  };
}
