import Adapter, { Database, Resource } from '@adminjs/sql';
import AdminJS from 'adminjs';
import type { ObjectStorage } from '../infrastructure/storage/storage.js';
import { type AdminDependencies, createActionHelpers } from './action-helpers.js';
import { createComponents } from './components.js';
import { type ColumnAccess, GuardedResource } from './guarded-resource.js';
import { attendeeOptions } from './resources/attendees.js';
import { eventOptions } from './resources/events.js';
import { registrationOptions } from './resources/registrations.js';
import { sessionOptions } from './resources/sessions.js';
import type { ResourceDependencies } from './resources/shared.js';
import { userOptions } from './resources/users.js';
import { translations } from './translations.js';

AdminJS.registerAdapter({ Database, Resource });

export const ADMIN_PATH = '/admin';

const COLUMNS: Record<string, ColumnAccess> = {
  events: {
    queryable: ['id', 'name', 'location', 'status', 'starts_at', 'ends_at', 'created_at'],
  },
  sessions: {
    queryable: ['id', 'title', 'event_id', 'starts_at', 'ends_at', 'capacity', 'created_at'],
  },
  attendees: {
    queryable: ['id', 'full_name', 'first_name', 'last_name', 'email', 'created_at'],
  },
  registrations: {
    queryable: ['id', 'session_id', 'attendee_id', 'status', 'registered_at', 'cancelled_at'],
  },
  users: {
    hidden: ['password_hash'],
    queryable: ['id', 'email', 'role', 'is_active', 'created_at'],
  },
};

export async function createAdmin(
  options: AdminDependencies & { databaseUrl: string; storage: ObjectStorage },
): Promise<AdminJS> {
  const { db, log, storage, databaseUrl } = options;
  const database = new URL(databaseUrl).pathname.slice(1);
  const metadata = await new Adapter('postgresql', {
    connectionString: databaseUrl,
    database,
  }).init();
  // The parser opens its own pool to read the schema. Close it; all queries use the app's pool.
  const [first] = metadata.tables();
  await first?.knex.destroy();

  const components = createComponents();
  const deps: ResourceDependencies = {
    db,
    log,
    storage,
    components,
    helpers: createActionHelpers({ db, log }),
  };
  const builders = {
    events: eventOptions,
    sessions: sessionOptions,
    attendees: attendeeOptions,
    registrations: registrationOptions,
    users: userOptions,
  };

  return new AdminJS({
    rootPath: ADMIN_PATH,
    loginPath: `${ADMIN_PATH}/login`,
    logoutPath: `${ADMIN_PATH}/logout`,
    componentLoader: components.loader,
    dashboard: { component: components.Dashboard },
    branding: { companyName: 'Event Registration', logo: false, withMadeWithLove: false },
    locale: { language: 'en', translations },
    resources: Object.entries(builders).map(([table, build]) => {
      const access = COLUMNS[table];
      if (!access) throw new Error(`No column access rules for ${table}`);
      return {
        resource: new GuardedResource(metadata.table(table), db, access),
        options: build(deps),
      };
    }),
  });
}
