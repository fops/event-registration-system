import type { ResourceOptions } from 'adminjs';
import { deleteAttendee } from '../../features/attendees/delete-attendee.js';
import { createAttendee, updateAttendee } from '../../features/attendees/save-attendee.js';
import { registerAttendee } from '../../features/registrations/register-attendee.js';
import {
  allowed,
  assistantProperty,
  baseActions,
  describedProperties,
  type ResourceDependencies,
} from './shared.js';

export function attendeeOptions({ helpers, components }: ResourceDependencies): ResourceOptions {
  const { record, create, remove } = helpers;

  return {
    navigation: { name: 'People', icon: 'Users' },
    sort: { sortBy: 'full_name', direction: 'asc' },
    listProperties: ['full_name', 'email', 'created_at'],
    filterProperties: ['full_name', 'email'],
    showProperties: ['first_name', 'last_name', 'email', 'history', 'assistant', 'created_at'],
    editProperties: ['assistant', 'first_name', 'last_name', 'email'],
    properties: describedProperties('attendees', {
      full_name: { isTitle: true },
      history: {
        type: 'string',
        components: { show: components.RelatedRegistrations },
        custom: { filterBy: 'attendee_id', title: 'Registration history' },
      },
      assistant: assistantProperty(components, 'attendees'),
    }),
    actions: {
      ...baseActions('attendees'),
      new: {
        isAccessible: allowed('attendees', 'new'),
        handler: create((ctx, input) => createAttendee(ctx, input)),
      },
      edit: {
        isAccessible: allowed('attendees', 'edit'),
        handler: record((ctx, id, input) => updateAttendee(ctx, id, input), 'Saved', {
          isForm: true,
        }),
      },
      delete: {
        isAccessible: allowed('attendees', 'delete'),
        handler: remove((ctx, id) => deleteAttendee(ctx, id)),
      },
      register: {
        actionType: 'record',
        icon: 'UserPlus',
        component: components.RegisterAction,
        custom: { select: 'sessions', field: 'session_id' },
        isAccessible: allowed('attendees', 'register'),
        handler: record(
          (ctx, id, input) => registerAttendee(ctx, { ...input, attendee_id: id }),
          'Registered',
        ),
      },
    },
  };
}
