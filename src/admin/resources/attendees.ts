import type { ResourceOptions } from 'adminjs';
import { createAttendee } from '../../features/attendees/services/create-attendee.js';
import { deleteAttendee } from '../../features/attendees/services/delete-attendee.js';
import { updateAttendee } from '../../features/attendees/services/update-attendee.js';
import { registerAttendee } from '../../features/registrations/services/register-attendee.js';
import { ACTION, RESOURCE } from '../../shared/auth/policy.constants.js';
import { NAVIGATION } from '../admin.constants.js';
import type { RegisterProps, ResourceDependencies } from '../admin.types.js';
import {
  allowed,
  assistantProperty,
  baseActions,
  describedProperties,
  registrationsProperty,
} from './shared.js';
import { ATTENDEE_VIEWS } from './views.constants.js';

export function attendeeOptions({ helpers, components }: ResourceDependencies): ResourceOptions {
  const { record, create, remove } = helpers;
  const resource = RESOURCE.attendees;
  const register: RegisterProps = { select: 'sessions', field: 'session_id' };

  return {
    ...ATTENDEE_VIEWS,
    navigation: NAVIGATION.people,
    sort: { sortBy: 'full_name', direction: 'asc' },
    properties: describedProperties(resource, {
      full_name: { isTitle: true },
      history: registrationsProperty(components, {
        title: 'Registration history',
        filterBy: 'attendee_id',
      }),
      assistant: assistantProperty(components, resource),
    }),
    actions: {
      ...baseActions(resource),
      new: {
        isAccessible: allowed(resource, ACTION.new),
        handler: create((ctx, input) => createAttendee(ctx, input)),
      },
      edit: {
        isAccessible: allowed(resource, ACTION.edit),
        handler: record((ctx, id, input) => updateAttendee(ctx, id, input), 'Saved', {
          isForm: true,
        }),
      },
      delete: {
        isAccessible: allowed(resource, ACTION.delete),
        handler: remove((ctx, id) => deleteAttendee(ctx, id)),
      },
      [ACTION.register]: {
        actionType: 'record',
        icon: 'UserPlus',
        component: components.RegisterAction,
        custom: register,
        isAccessible: allowed(resource, ACTION.register),
        handler: record(
          (ctx, id, input) => registerAttendee(ctx, { ...input, attendee_id: id }),
          'Registered',
        ),
      },
    },
  };
}
