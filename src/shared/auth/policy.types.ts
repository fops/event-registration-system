import type { RESOURCE, ROLES } from './policy.constants.js';

export type Role = (typeof ROLES)[number];

export type ResourceId = (typeof RESOURCE)[keyof typeof RESOURCE];

export type CurrentUser = {
  id: string;
  email: string;
  role: Role;
};
