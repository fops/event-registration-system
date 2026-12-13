import type { loadConfig } from './env.js';

export type Config = ReturnType<typeof loadConfig>;
