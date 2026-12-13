import { z } from 'zod';

const DEV_SECRET_MARKER = 'local-dev-only';

const bool = z.enum(['true', 'false']).transform((value) => value === 'true');
const optionalString = z
  .string()
  .optional()
  .transform((value) => (value ? value : undefined));

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, 'must be a postgres:// URL'),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(50).default(5),
  SESSION_SECRET: z.string().min(32),
  COOKIE_SECURE: bool.optional(),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  LOG_LEVEL: z.enum(['silent', 'debug', 'info', 'warn', 'error']).default('info'),
  S3_ENDPOINT: z.url(),
  S3_REGION: z.string().min(1).default('us-east-1'),
  S3_BUCKET: z.string().min(1),
  S3_ACCESS_KEY_ID: z.string().min(1),
  S3_SECRET_ACCESS_KEY: z.string().min(1),
  S3_FORCE_PATH_STYLE: bool.default(true),
  GEMINI_API_KEY: optionalString,
  AI_MODEL: z.string().min(1).default('gemini-3.5-flash-lite'),
  AI_DAILY_BUDGET: z.coerce.number().int().min(0).default(200),
  AI_TIMEOUT_MS: z.coerce.number().int().positive().default(10_000),
});

export type Config = ReturnType<typeof loadConfig>;

/** Validates the environment once at startup; there are no fallbacks for infrastructure. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env) {
  const result = schema.safeParse(env);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('\n  ');
    throw new Error(`Invalid environment configuration:\n  ${problems}`);
  }
  const values = result.data;
  const cookieSecure = values.COOKIE_SECURE ?? values.NODE_ENV === 'production';
  if (cookieSecure && values.SESSION_SECRET.includes(DEV_SECRET_MARKER)) {
    throw new Error('SESSION_SECRET still holds the local development placeholder');
  }
  return {
    env: values.NODE_ENV,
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
      model: values.AI_MODEL,
      dailyBudget: values.AI_DAILY_BUDGET,
      timeoutMs: values.AI_TIMEOUT_MS,
    },
  };
}
