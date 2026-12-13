import type { Action, ActionResponse } from 'adminjs';
import { EVENT_STATUS } from '../../features/events/event.constants.js';
import { cancelEvent } from '../../features/events/services/cancel-event.js';
import { publishEvent } from '../../features/events/services/publish-event.js';
import { listEventSessions } from '../../features/sessions/services/list-event-sessions.js';
import { ACTION, RESOURCE } from '../../shared/auth/policy.constants.js';
import { can } from '../../shared/auth/policy.js';
import { currentUser } from '../actions/action-context.js';
import type { ResourceDependencies } from '../admin.types.js';
import { allowed } from './shared.js';

const CONFIRM = {
  publish: 'Publish this event and open registration for its sessions?',
  cancel:
    'Cancel this event? This cannot be undone. New registrations are blocked and existing ones are kept as history.',
  bulkPublish: 'Publish the selected events? Each one is checked separately.',
};

/** Status changes and the data source of the inline session editor. */
export function eventActions(
  dependencies: ResourceDependencies,
): Record<string, Partial<Action<ActionResponse>>> {
  const { db, helpers, components } = dependencies;
  const { record, bulk } = helpers;
  const component = components.ConfirmAction;

  return {
    [ACTION.publish]: {
      actionType: 'record',
      icon: 'Send',
      component,
      custom: { message: CONFIRM.publish },
      isAccessible: allowed(RESOURCE.events, ACTION.publish),
      isVisible: ({ record: r }) => r?.params.status === EVENT_STATUS.draft,
      handler: record((ctx, id) => publishEvent(ctx, id), 'Event published'),
    },
    [ACTION.cancelEvent]: {
      actionType: 'record',
      icon: 'XCircle',
      component,
      custom: { message: CONFIRM.cancel },
      isAccessible: allowed(RESOURCE.events, ACTION.cancelEvent),
      isVisible: ({ record: r }) => r?.params.status !== EVENT_STATUS.cancelled,
      handler: record((ctx, id) => cancelEvent(ctx, id), 'Event cancelled'),
    },
    [ACTION.bulkPublish]: {
      actionType: 'bulk',
      icon: 'Send',
      component,
      custom: { message: CONFIRM.bulkPublish },
      isAccessible: allowed(RESOURCE.events, ACTION.bulkPublish),
      isVisible: ({ currentAdmin }) =>
        can(currentUser(currentAdmin).role, RESOURCE.events, ACTION.bulkPublish),
      handler: bulk((ctx, id) => publishEvent(ctx, id), 'Published'),
    },
    [ACTION.eventSessions]: {
      actionType: 'record',
      isVisible: false,
      component: false,
      isAccessible: allowed(RESOURCE.events, ACTION.eventSessions),
      handler: async (_request, _response, context) => {
        const eventId = String(context.record?.id());
        const sessions = await listEventSessions(db, eventId);

        return { record: context.record?.toJSON(context.currentAdmin), sessions };
      },
    },
  };
}
