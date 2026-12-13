import argon2 from 'argon2';
import { ARGON2_COST } from '../auth.constants.js';

const OPTIONS = { type: argon2.argon2id, ...ARGON2_COST } as const;

export async function hashPassword(password: string): Promise<string> {
  const hash = await argon2.hash(password, OPTIONS);

  return hash;
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  const matches = await argon2.verify(hash, password);

  return matches;
}
