import type { ResourceOptions } from 'adminjs';
import {
  REGISTRATION_STATUS,
  REGISTRATION_STATUSES,
} from '../../features/registrations/registration.constants.js';
import { cancelRegistration } from '../../features/registrations/services/cancel-registration.js';
import { reactivateRegistration } from '../../features/registrations/services/reactivate-registration.js';
import { registerAttendee } from '../../features/registrations/services/register-attendee.js';
import { ACTION, RESOURCE } from '../../shared/auth/policy.constants.js';
import { NAVIGATION } from '../admin.constants.js';
import type { ResourceDependencies } from '../admin.types.js';
import {
  allowed,
  assistantProperty,
  baseActions,
  describedProperties,
  statusProperty,
  taggedReference,
} from './shared.js';
import { REGISTRATION_VIEWS } from './views.constants.js';

export function registrationOptions(dependencies: ResourceDependencies): ResourceOptions {
  const { helpers, components } = dependencies;
  const { record, create } = helpers;
  const resource = RESOURCE.registrations;

  return {
    ...REGISTRATION_VIEWS,
    navigation: NAVIGATION.people,
    sort: { sortBy: 'registered_at', direction: 'desc' },
    properties: describedProperties(resource, {
      status: statusProperty(components, REGISTRATION_STATUSES),
      session_id: taggedReference(components),
      assistant: assistantProperty(components, resource),
    }),
    actions: {
      ...baseActions(resource),
      new: {
        isAccessible: allowed(resource, ACTION.new),
        handler: create(async (ctx, input) => {
          const registration = await registerAttendee(ctx, input);

          return registration.id;
        }),
      },
      edit: { isAccessible: false, isVisible: false },
      delete: { isAccessible: false, isVisible: false },
      [ACTION.cancelRegistration]: {
        actionType: 'record',
        icon: 'XCircle',
        component: components.ConfirmAction,
        custom: { message: 'Cancel this registration and release the seat?' },
        isAccessible: allowed(resource, ACTION.cancelRegistration),
        isVisible: ({ record: r }) => r?.params.status === REGISTRATION_STATUS.confirmed,
        handler: record((ctx, id) => cancelRegistration(ctx, id), 'Registration cancelled'),
      },
      [ACTION.reactivate]: {
        actionType: 'record',
        icon: 'RotateCcw',
        component: components.ConfirmAction,
        custom: { message: 'Reactivate this registration? A free seat is required.' },
        isAccessible: allowed(resource, ACTION.reactivate),
        isVisible: ({ record: r }) => r?.params.status === REGISTRATION_STATUS.cancelled,
        handler: record((ctx, id) => reactivateRegistration(ctx, id), 'Registration reactivated'),
      },
    },
  };
}
