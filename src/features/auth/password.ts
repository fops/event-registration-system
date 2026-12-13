import argon2 from 'argon2';

export const MIN_PASSWORD_LENGTH = 12;

// OWASP's minimum Argon2id profile; small enough for a 512 MB instance.
const OPTIONS = { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

export const hashPassword = (password: string) => argon2.hash(password, OPTIONS);
export const verifyPassword = (hash: string, password: string) => argon2.verify(hash, password);
