import type { ResourceOptions } from 'adminjs';
import { cancelRegistration } from '../../features/registrations/cancel-registration.js';
import { reactivateRegistration } from '../../features/registrations/reactivate-registration.js';
import { registerAttendee } from '../../features/registrations/register-attendee.js';
import { REGISTRATION_STATUSES } from '../../features/registrations/registration.schema.js';
import {
  allowed,
  assistantProperty,
  baseActions,
  choices,
  describedProperties,
  type ResourceDependencies,
} from './shared.js';

export function registrationOptions({
  helpers,
  components,
}: ResourceDependencies): ResourceOptions {
  const { record, create } = helpers;

  return {
    navigation: { name: 'People', icon: 'Users' },
    sort: { sortBy: 'registered_at', direction: 'desc' },
    listProperties: ['attendee_id', 'session_id', 'status', 'registered_at'],
    filterProperties: ['session_id', 'attendee_id', 'status'],
    showProperties: ['attendee_id', 'session_id', 'status', 'registered_at', 'cancelled_at'],
    editProperties: ['assistant', 'session_id', 'attendee_id'],
    properties: describedProperties('registrations', {
      status: { availableValues: choices(REGISTRATION_STATUSES) },
      assistant: assistantProperty(components, 'registrations'),
    }),
    actions: {
      ...baseActions('registrations'),
      new: {
        isAccessible: allowed('registrations', 'new'),
        handler: create(async (ctx, input) => (await registerAttendee(ctx, input)).id),
      },
      edit: { isAccessible: false, isVisible: false },
      delete: { isAccessible: false, isVisible: false },
      cancelRegistration: {
        actionType: 'record',
        icon: 'XCircle',
        component: components.ConfirmAction,
        custom: { message: 'Cancel this registration and release the seat?' },
        isAccessible: allowed('registrations', 'cancelRegistration'),
        isVisible: ({ record: r }) => r?.params.status === 'confirmed',
        handler: record((ctx, id) => cancelRegistration(ctx, id), 'Registration cancelled'),
      },
      reactivate: {
        actionType: 'record',
        icon: 'RotateCcw',
        component: components.ConfirmAction,
        custom: { message: 'Reactivate this registration? A free seat is required.' },
        isAccessible: allowed('registrations', 'reactivate'),
        isVisible: ({ record: r }) => r?.params.status === 'cancelled',
        handler: record((ctx, id) => reactivateRegistration(ctx, id), 'Registration reactivated'),
      },
    },
  };
}
