import { z } from 'zod';
import { AI_DEFAULTS } from '../features/ai-assistant/ai.constants.js';
import {
  CONFIG_DEFAULTS,
  DEV_SECRET_MARKER,
  MIN_SESSION_SECRET_LENGTH,
} from './config.constants.js';

const bool = z.enum(['true', 'false']).transform((value) => value === 'true');

const optionalString = z
  .string()
  .optional()
  .transform((value) => (value ? value : undefined));

const positiveInteger = z.coerce.number().int().positive();

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: positiveInteger.default(CONFIG_DEFAULTS.port),
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, 'must be a postgres:// URL'),
  DATABASE_POOL_MAX: positiveInteger
    .max(CONFIG_DEFAULTS.maxDatabasePool)
    .default(CONFIG_DEFAULTS.databasePoolMax),
  SESSION_SECRET: z.string().min(MIN_SESSION_SECRET_LENGTH),
  COOKIE_SECURE: bool.optional(),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  LOG_LEVEL: z.enum(['silent', 'debug', 'info', 'warn', 'error']).default(CONFIG_DEFAULTS.logLevel),
  S3_ENDPOINT: z.url(),
  S3_REGION: z.string().min(1).default(CONFIG_DEFAULTS.s3Region),
  S3_BUCKET: z.string().min(1),
  S3_ACCESS_KEY_ID: z.string().min(1),
  S3_SECRET_ACCESS_KEY: z.string().min(1),
  S3_FORCE_PATH_STYLE: bool.default(true),
  GEMINI_API_KEY: optionalString,
  GITHUB_CLIENT_ID: optionalString,
  GITHUB_CLIENT_SECRET: optionalString,
  APP_URL: optionalString,
  /** Set by Render; used when APP_URL is not. */
  RENDER_EXTERNAL_URL: optionalString,
  AI_BASE_URL: z.url().default(AI_DEFAULTS.baseUrl),
  AI_MODEL: z.string().min(1).default(AI_DEFAULTS.model),
  AI_DAILY_BUDGET: z.coerce.number().int().min(0).default(AI_DEFAULTS.dailyBudget),
  AI_TIMEOUT_MS: positiveInteger.default(AI_DEFAULTS.timeoutMs),
});

function readEnvironment(env: NodeJS.ProcessEnv) {
  const result = schema.safeParse(env);

  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('\n  ');

    throw new Error(`Invalid environment configuration:\n  ${problems}`);
  }

  return result.data;
}

/** GitHub sign-in is all or nothing: a half-configured provider stops the start-up. */
function githubSettings(values: ReturnType<typeof readEnvironment>) {
  const { GITHUB_CLIENT_ID: clientId, GITHUB_CLIENT_SECRET: clientSecret } = values;
  const appUrl = values.APP_URL ?? values.RENDER_EXTERNAL_URL;

  if (!clientId && !clientSecret) {
    return null;
  }

  if (!clientId || !clientSecret || !appUrl) {
    throw new Error('GitHub sign-in needs GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET and APP_URL');
  }

  return { clientId, clientSecret, appUrl };
}

/** Validates the environment once at startup; there are no fallbacks for infrastructure. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env) {
  const values = readEnvironment(env);
  const cookieSecure = values.COOKIE_SECURE ?? values.NODE_ENV === 'production';

  if (cookieSecure && values.SESSION_SECRET.includes(DEV_SECRET_MARKER)) {
    throw new Error('SESSION_SECRET still holds the local development placeholder');
  }

  return {
    env: values.NODE_ENV,
    github: githubSettings(values),
    port: values.PORT,
    logLevel: values.LOG_LEVEL,
    trustProxy: values.TRUST_PROXY,
    database: { url: values.DATABASE_URL, poolMax: values.DATABASE_POOL_MAX },
    session: { secret: values.SESSION_SECRET, cookieSecure },
    storage: {
      endpoint: values.S3_ENDPOINT,
      region: values.S3_REGION,
      bucket: values.S3_BUCKET,
      accessKeyId: values.S3_ACCESS_KEY_ID,
      secretAccessKey: values.S3_SECRET_ACCESS_KEY,
      forcePathStyle: values.S3_FORCE_PATH_STYLE,
    },
    ai: {
      apiKey: values.GEMINI_API_KEY,
      baseUrl: values.AI_BASE_URL,
      model: values.AI_MODEL,
      dailyBudget: values.AI_DAILY_BUDGET,
      timeoutMs: values.AI_TIMEOUT_MS,
    },
  };
}
