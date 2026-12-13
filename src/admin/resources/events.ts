import type { ResourceOptions } from 'adminjs';
import { cancelEvent } from '../../features/events/cancel-event.js';
import { createEvent } from '../../features/events/create-event.js';
import { deleteEvent } from '../../features/events/delete-event.js';
import { EVENT_STATUSES } from '../../features/events/event.schema.js';
import { countSessionsByEvent } from '../../features/events/list-events.js';
import { publishEvent } from '../../features/events/publish-event.js';
import { updateEvent } from '../../features/events/update-event.js';
import { listEventSessions } from '../../features/sessions/list-sessions.js';
import { can } from '../../shared/auth/policy.js';
import { currentUser } from '../action-helpers.js';
import {
  allowed,
  assistantProperty,
  baseActions,
  choices,
  describedProperties,
  type ResourceDependencies,
  withComputed,
} from './shared.js';

export function eventOptions(deps: ResourceDependencies): ResourceOptions {
  const { db, helpers, components, storage } = deps;
  const { record, create, remove, bulk } = helpers;

  const sessionCounts = withComputed(async (ids) => {
    const counts = await countSessionsByEvent(db, ids);
    return new Map(ids.map((id) => [id, { session_count: counts.get(id) ?? 0 }]));
  });
  const computed = { type: 'number' as const };

  return {
    navigation: { name: 'Events', icon: 'Calendar' },
    sort: { sortBy: 'starts_at', direction: 'desc' },
    listProperties: ['name', 'location', 'status', 'starts_at', 'session_count'],
    filterProperties: ['name', 'location', 'status', 'starts_at', 'ends_at'],
    showProperties: [
      'name',
      'status',
      'location',
      'starts_at',
      'ends_at',
      'description',
      'session_count',
      'banner',
      'sessions',
      'assistant',
      'created_at',
      'updated_at',
    ],
    editProperties: [
      'assistant',
      'name',
      'description',
      'location',
      'starts_at',
      'ends_at',
      'banner',
      'sessions',
    ],
    properties: describedProperties('events', {
      name: { isTitle: true },
      description: { type: 'textarea' },
      status: { availableValues: choices(EVENT_STATUSES) },
      session_count: computed,
      banner: {
        type: 'string',
        components: { edit: components.BannerField, show: components.BannerField },
      },
      sessions: {
        type: 'string',
        components: { edit: components.SessionsEditor, show: components.SessionsEditor },
      },
      assistant: assistantProperty(components, 'events'),
    }),
    actions: {
      ...baseActions('events'),
      list: { isAccessible: allowed('events', 'list'), after: sessionCounts },
      show: { isAccessible: allowed('events', 'show'), after: sessionCounts },
      new: {
        isAccessible: allowed('events', 'new'),
        handler: create(async (ctx, input) => (await createEvent(ctx, input)).id),
      },
      edit: {
        isAccessible: allowed('events', 'edit'),
        isVisible: ({ record: r }) => r?.params.status !== 'cancelled',
        handler: record((ctx, id, input) => updateEvent(ctx, id, input), 'Saved', { isForm: true }),
      },
      delete: {
        isAccessible: allowed('events', 'delete'),
        isVisible: ({ record: r }) => r?.params.status === 'draft',
        handler: remove((ctx, id) => deleteEvent(ctx, storage, id)),
      },
      publish: {
        actionType: 'record',
        icon: 'Send',
        component: components.ConfirmAction,
        custom: { message: 'Publish this event and open registration for its sessions?' },
        isAccessible: allowed('events', 'publish'),
        isVisible: ({ record: r }) => r?.params.status === 'draft',
        handler: record((ctx, id) => publishEvent(ctx, id), 'Event published'),
      },
      cancelEvent: {
        actionType: 'record',
        icon: 'XCircle',
        component: components.ConfirmAction,
        custom: {
          message:
            'Cancel this event? This cannot be undone. New registrations are blocked and existing ones are kept as history.',
        },
        isAccessible: allowed('events', 'cancelEvent'),
        isVisible: ({ record: r }) => r?.params.status !== 'cancelled',
        handler: record((ctx, id) => cancelEvent(ctx, id), 'Event cancelled'),
      },
      bulkPublish: {
        actionType: 'bulk',
        icon: 'Send',
        component: components.ConfirmAction,
        custom: { message: 'Publish the selected events? Each one is checked separately.' },
        isAccessible: allowed('events', 'bulkPublish'),
        isVisible: ({ currentAdmin }) =>
          can(currentUser(currentAdmin).role, 'events', 'bulkPublish'),
        handler: bulk((ctx, id) => publishEvent(ctx, id), 'Published'),
      },
      // Data source for the inline session editor.
      sessions: {
        actionType: 'record',
        isVisible: false,
        component: false,
        isAccessible: allowed('events', 'sessions'),
        handler: async (_request, _response, context) => ({
          record: context.record?.toJSON(context.currentAdmin),
          sessions: await listEventSessions(db, String(context.record?.id())),
        }),
      },
    },
  };
}
