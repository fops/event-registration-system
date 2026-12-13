import type { ResourceOptions } from 'adminjs';
import { createUser } from '../../features/users/services/create-user.js';
import { resetPassword } from '../../features/users/services/reset-password.js';
import { updateUser } from '../../features/users/services/update-user.js';
import { ACTION, RESOURCE, ROLES } from '../../shared/auth/policy.constants.js';
import { currentUser } from '../actions/action-context.js';
import { NAVIGATION } from '../admin.constants.js';
import type { ResourceDependencies } from '../admin.types.js';
import { allowed, assistantProperty, baseActions, choices, describedProperties } from './shared.js';
import { USER_VIEWS } from './views.constants.js';

export function userOptions({ helpers, components }: ResourceDependencies): ResourceOptions {
  const { record, create } = helpers;
  const resource = RESOURCE.users;

  return {
    ...USER_VIEWS,
    navigation: NAVIGATION.administration,
    sort: { sortBy: 'email', direction: 'asc' },
    properties: describedProperties(resource, {
      email: { isTitle: true },
      role: { availableValues: choices(ROLES) },
      password: { type: 'password', components: { edit: components.PasswordField } },
      assistant: assistantProperty(components, resource),
    }),
    actions: {
      ...baseActions(resource),
      new: {
        isAccessible: allowed(resource, ACTION.new),
        handler: create((ctx, input) => createUser(ctx, input)),
      },
      edit: {
        isAccessible: allowed(resource, ACTION.edit),
        handler: record(
          (ctx, id, input, context) =>
            updateUser(ctx, currentUser(context.currentAdmin), id, input),
          'Saved',
          { isForm: true },
        ),
      },
      delete: { isAccessible: false, isVisible: false },
      [ACTION.resetPassword]: {
        actionType: 'record',
        icon: 'Key',
        component: components.ResetPassword,
        isAccessible: allowed(resource, ACTION.resetPassword),
        handler: record((ctx, id, input) => resetPassword(ctx, id, input), 'Password changed'),
      },
    },
  };
}
