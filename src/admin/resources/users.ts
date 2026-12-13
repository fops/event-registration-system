import type { ResourceOptions } from 'adminjs';
import { createUser } from '../../features/users/create-user.js';
import { resetPassword } from '../../features/users/reset-password.js';
import { updateUser } from '../../features/users/update-user.js';
import { ROLES } from '../../shared/auth/policy.js';
import { currentUser } from '../action-helpers.js';
import {
  allowed,
  assistantProperty,
  baseActions,
  choices,
  describedProperties,
  type ResourceDependencies,
} from './shared.js';

export function userOptions({ helpers, components }: ResourceDependencies): ResourceOptions {
  const { record, create } = helpers;

  return {
    navigation: { name: 'Administration', icon: 'Shield' },
    sort: { sortBy: 'email', direction: 'asc' },
    listProperties: ['email', 'role', 'is_active', 'created_at'],
    filterProperties: ['email', 'role', 'is_active'],
    showProperties: ['email', 'role', 'is_active', 'created_at', 'updated_at'],
    editProperties: ['assistant', 'email', 'password', 'role', 'is_active'],
    properties: describedProperties('users', {
      email: { isTitle: true },
      role: { availableValues: choices(ROLES) },
      password: { type: 'password', components: { edit: components.PasswordField } },
      assistant: assistantProperty(components, 'users'),
    }),
    actions: {
      ...baseActions('users'),
      new: {
        isAccessible: allowed('users', 'new'),
        handler: create((ctx, input) => createUser(ctx, input)),
      },
      edit: {
        isAccessible: allowed('users', 'edit'),
        handler: record(
          (ctx, id, input, context) =>
            updateUser(ctx, currentUser(context.currentAdmin), id, input),
          'Saved',
          { isForm: true },
        ),
      },
      delete: { isAccessible: false, isVisible: false },
      resetPassword: {
        actionType: 'record',
        icon: 'Key',
        component: components.ResetPassword,
        isAccessible: allowed('users', 'resetPassword'),
        handler: record((ctx, id, input) => resetPassword(ctx, id, input), 'Password changed'),
      },
    },
  };
}
