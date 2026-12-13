import type { ResourceOptions } from 'adminjs';
import { countConfirmedBySession } from '../../features/registrations/registration.queries.js';
import { registerAttendee } from '../../features/registrations/services/register-attendee.js';
import { createSession } from '../../features/sessions/services/create-session.js';
import { deleteSession } from '../../features/sessions/services/delete-session.js';
import { updateSession } from '../../features/sessions/services/update-session.js';
import { findSessionCapacities } from '../../features/sessions/session.queries.js';
import type { Database } from '../../infrastructure/database/connection.js';
import { ACTION, RESOURCE } from '../../shared/auth/policy.constants.js';
import { NAVIGATION } from '../admin.constants.js';
import type { RegisterProps, ResourceDependencies } from '../admin.types.js';
import {
  allowed,
  assistantProperty,
  baseActions,
  describedProperties,
  registrationsProperty,
  withComputed,
} from './shared.js';
import { SESSION_VIEWS } from './views.constants.js';

function seatColumns(db: Database) {
  return withComputed(async (ids) => {
    const confirmed = await countConfirmedBySession(db, ids);
    const capacities = ids.length ? await findSessionCapacities(db, ids) : [];

    return new Map(
      capacities.map(({ id, capacity }) => {
        const taken = confirmed.get(id) ?? 0;

        return [id, { confirmed: taken, available: capacity - taken }];
      }),
    );
  });
}

export function sessionOptions({ db, helpers, components }: ResourceDependencies): ResourceOptions {
  const { record, create, remove } = helpers;
  const resource = RESOURCE.sessions;
  const seats = seatColumns(db);
  const register: RegisterProps = { select: 'attendees', field: 'attendee_id' };

  return {
    ...SESSION_VIEWS,
    navigation: NAVIGATION.events,
    sort: { sortBy: 'starts_at', direction: 'desc' },
    properties: describedProperties(resource, {
      title: { isTitle: true },
      description: { type: 'textarea' },
      confirmed: { type: 'number' },
      available: { type: 'number' },
      history: registrationsProperty(components, {
        title: 'Registrations',
        filterBy: 'session_id',
      }),
      assistant: assistantProperty(components, resource),
    }),
    actions: {
      ...baseActions(resource),
      list: { isAccessible: allowed(resource, ACTION.list), after: seats },
      show: { isAccessible: allowed(resource, ACTION.show), after: seats },
      new: {
        isAccessible: allowed(resource, ACTION.new),
        handler: create(async (ctx, input) => {
          const session = await createSession(ctx, input);

          return session.id;
        }),
      },
      edit: {
        isAccessible: allowed(resource, ACTION.edit),
        handler: record((ctx, id, input) => updateSession(ctx, id, input), 'Saved', {
          isForm: true,
        }),
      },
      delete: {
        isAccessible: allowed(resource, ACTION.delete),
        handler: remove((ctx, id) => deleteSession(ctx, id)),
      },
      [ACTION.registerAttendee]: {
        actionType: 'record',
        icon: 'UserPlus',
        component: components.RegisterAction,
        custom: register,
        isAccessible: allowed(resource, ACTION.registerAttendee),
        handler: record(
          (ctx, id, input) => registerAttendee(ctx, { ...input, session_id: id }),
          'Attendee registered',
        ),
      },
    },
  };
}
