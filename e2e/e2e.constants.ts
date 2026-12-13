export const E2E_PORT = 3100;

export const E2E_DATABASE = 'events_e2e';

export const E2E_DATABASE_SERVER = 'postgres://app:app@localhost:54320';

export const E2E_PASSWORD = 'a-long-e2e-password';

export const E2E_ADMIN = 'admin@example.test';
export const E2E_STAFF = 'staff@example.test';

export const E2E_ENV = {
  NODE_ENV: 'production',
  ADMIN_JS_SKIP_BUNDLE: 'true',
  PORT: String(E2E_PORT),
  DATABASE_URL: `${E2E_DATABASE_SERVER}/${E2E_DATABASE}`,
  SESSION_SECRET: 'e2e-only-session-secret-of-sufficient-length',
  COOKIE_SECURE: 'false',
  S3_ENDPOINT: 'http://localhost:8333',
  S3_BUCKET: 'event-banners',
  S3_ACCESS_KEY_ID: 'local-access-key',
  S3_SECRET_ACCESS_KEY: 'local-secret-key',
  LOG_LEVEL: 'warn',
};
