import type { BaseRecord } from 'adminjs';
import type { Database } from '../infrastructure/database/connection.js';
import type { ObjectStorage } from '../infrastructure/storage/storage.types.js';
import type { Logger } from '../shared/observability/logger.js';
import type { ActionHelpers } from './actions/index.js';
import type { Components } from './components.js';

export type AdminDependencies = {
  db: Database;
  log: Logger;
};

export type ResourceDependencies = AdminDependencies & {
  helpers: ActionHelpers;
  components: Components;
  storage: ObjectStorage;
};

export type ColumnAccess = {
  hidden?: string[];
  queryable: string[];
};

export type ListOptions = {
  limit?: number;
  offset?: number;
  sort?: { sortBy?: string; direction?: 'asc' | 'desc' };
};

export type RecordList = BaseRecord[];

/* Values the server hands to React components, so nothing is typed out twice. */

export type BannerProps = {
  apiUrl: string;
  maxBytes: number;
  accept: string;
  editorRole: string;
};

export type SessionsEditorProps = {
  editorRole: string;
  defaultCapacity: number;
  eventResource: string;
  sessionResource: string;
  listAction: string;
  createAction: string;
  editAction: string;
};

export type RelatedProps = {
  title: string;
  filterBy: 'session_id' | 'attendee_id';
  resource: string;
  resourceUrl: string;
  pageSize: number;
};

export type AssistantProps = {
  resource: string;
  endpoint: string;
  maxLength: number;
};

export type RegisterProps = {
  select: 'sessions' | 'attendees';
  field: 'session_id' | 'attendee_id';
};

export type DashboardData = {
  message: string;
  links: { label: string; href: string }[];
};
