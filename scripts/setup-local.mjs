/*
 * Creates the files that hold passwords and keys. They are git-ignored, so nothing in the
 * repository can sign in anywhere. Existing files are never overwritten.
 */
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const SECRET_BYTES = 18;
const random = () => randomBytes(SECRET_BYTES).toString('base64url');

const secrets = {
  DB_PASSWORD: random(),
  // The prefix lets the application refuse this value if it ever reaches production.
  SESSION_SECRET: `local-dev-only-${random()}${random()}`,
  S3_ACCESS_KEY: random(),
  S3_SECRET_KEY: random(),
  ADMIN_PASSWORD: random(),
  STAFF_PASSWORD: random(),
};

const fill = (template) =>
  template.replace(/\{\{(\w+)\}\}/g, (_match, name) => {
    if (!(name in secrets)) {
      throw new Error(`Unknown placeholder ${name}`);
    }

    return secrets[name];
  });

function create(path, content) {
  if (existsSync(path)) {
    console.log(`kept    ${path}`);

    return false;
  }

  writeFileSync(path, content);
  console.log(`created ${path}`);

  return true;
}

const created = create('docker/local.env', fill(readFileSync('docker/local.env.example', 'utf8')));

// The other files must use the same secrets as docker/local.env, so read them back from it.
if (!created) {
  const current = readFileSync('docker/local.env', 'utf8');
  const value = (key) => new RegExp(`^${key}=(.*)$`, 'm').exec(current)?.[1] ?? '';

  Object.assign(secrets, {
    DB_PASSWORD: value('POSTGRES_PASSWORD'),
    SESSION_SECRET: value('SESSION_SECRET'),
    S3_ACCESS_KEY: value('S3_ACCESS_KEY_ID'),
    S3_SECRET_KEY: value('S3_SECRET_ACCESS_KEY'),
    ADMIN_PASSWORD: value('SEED_ADMIN_PASSWORD'),
    STAFF_PASSWORD: value('SEED_STAFF_PASSWORD'),
  });
}

create('.env', fill(readFileSync('.env.example', 'utf8')));

create(
  'docker/seaweedfs-s3.json',
  `${JSON.stringify(
    {
      identities: [
        {
          name: 'local',
          credentials: [{ accessKey: secrets.S3_ACCESS_KEY, secretKey: secrets.S3_SECRET_KEY }],
          actions: ['Admin', 'Read', 'Write', 'List', 'Tagging'],
        },
      ],
    },
    null,
    2,
  )}\n`,
);

create(
  'CREDENTIALS.local.md',
  `# Local logins (private, git-ignored)

http://localhost:3000/admin

| Role  | Email              | Password |
|-------|--------------------|----------|
| Admin | admin@example.test | ${secrets.ADMIN_PASSWORD} |
| Staff | staff@example.test | ${secrets.STAFF_PASSWORD} |

Database, storage and session secrets are in \`docker/local.env\` (containers) and \`.env\`
(\`pnpm dev\`).
`,
);
