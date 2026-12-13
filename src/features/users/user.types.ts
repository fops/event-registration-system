import type { z } from 'zod';
import type { Role } from '../../shared/auth/policy.types.js';
import type { createUserInput, updateUserInput } from './user.schema.js';

export type CreateUserInput = z.output<typeof createUserInput>;

export type UpdateUserInput = z.output<typeof updateUserInput>;

export type UserRow = {
  id: string;
  email: string;
  password_hash: string;
  role: Role;
  is_active: boolean;
  github_id: string | null;
  sessions_valid_after: Date | null;
  created_at: Date;
  updated_at: Date;
};
