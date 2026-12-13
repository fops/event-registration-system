import Adapter, { Database, Resource } from '@adminjs/sql';
import AdminJS from 'adminjs';
import type { ObjectStorage } from '../infrastructure/storage/storage.types.js';
import { RESOURCE } from '../shared/auth/policy.constants.js';
import { createActionHelpers } from './actions/index.js';
import { ADMIN_PATHS, COLUMN_ACCESS } from './admin.constants.js';
import type { AdminDependencies, ResourceDependencies } from './admin.types.js';
import { createComponents } from './components.js';
import { dashboardHandler } from './dashboard.js';
import { GuardedResource } from './guarded-resource.js';
import { attendeeOptions } from './resources/attendees.js';
import { eventOptions } from './resources/events.js';
import { registrationOptions } from './resources/registrations.js';
import { sessionOptions } from './resources/sessions.js';
import { userOptions } from './resources/users.js';
import { TRANSLATIONS } from './translations.constants.js';

AdminJS.registerAdapter({ Database, Resource });

const RESOURCE_OPTIONS = {
  [RESOURCE.events]: eventOptions,
  [RESOURCE.sessions]: sessionOptions,
  [RESOURCE.attendees]: attendeeOptions,
  [RESOURCE.registrations]: registrationOptions,
  [RESOURCE.users]: userOptions,
};

/** Reads the table definitions, then closes the parser's own connection pool. */
async function readSchema(databaseUrl: string) {
  const database = new URL(databaseUrl).pathname.slice(1);
  const adapter = new Adapter('postgresql', { connectionString: databaseUrl, database });
  const metadata = await adapter.init();
  const [first] = metadata.tables();

  await first?.knex.destroy();

  return metadata;
}

export async function createAdmin(
  options: AdminDependencies & { databaseUrl: string; storage: ObjectStorage },
): Promise<AdminJS> {
  const { db, log, storage, databaseUrl } = options;
  const metadata = await readSchema(databaseUrl);
  const components = createComponents();

  const dependencies: ResourceDependencies = {
    db,
    log,
    storage,
    components,
    helpers: createActionHelpers({ db, log }),
  };

  const resources = Object.entries(RESOURCE_OPTIONS).map(([table, build]) => {
    const access = COLUMN_ACCESS[table];

    if (!access) {
      throw new Error(`No column access rules for ${table}`);
    }

    return {
      resource: new GuardedResource(metadata.table(table), db, access),
      options: build(dependencies),
    };
  });

  return new AdminJS({
    rootPath: ADMIN_PATHS.root,
    loginPath: ADMIN_PATHS.login,
    logoutPath: ADMIN_PATHS.logout,
    componentLoader: components.loader,
    dashboard: { component: components.Dashboard, handler: dashboardHandler },
    branding: { companyName: 'Event Registration', logo: false, withMadeWithLove: false },
    locale: { language: 'en', translations: TRANSLATIONS },
    resources,
  });
}
