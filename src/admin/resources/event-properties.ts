import type { PropertyOptions } from 'adminjs';
import {
  BANNER_MIME_TYPES,
  MAX_BANNER_BYTES,
} from '../../features/events/banner/banner.constants.js';
import { EVENT_STATUSES } from '../../features/events/event.constants.js';
import { SESSION_LIMITS } from '../../features/sessions/session.constants.js';
import { ACTION, RESOURCE, ROLE } from '../../shared/auth/policy.constants.js';
import { ADMIN_PATHS } from '../admin.constants.js';
import type { BannerProps, SessionsEditorProps } from '../admin.types.js';
import type { Components } from '../components.js';
import { assistantProperty, describedProperties, statusProperty } from './shared.js';

function bannerProperty(components: Components): PropertyOptions {
  const custom: BannerProps = {
    apiUrl: `${ADMIN_PATHS.root}${ADMIN_PATHS.bannerApi}`,
    maxBytes: MAX_BANNER_BYTES,
    accept: BANNER_MIME_TYPES.join(','),
    editorRole: ROLE.admin,
  };

  return {
    type: 'string',
    components: { edit: components.BannerField, show: components.BannerField },
    custom,
  };
}

function sessionsProperty(components: Components): PropertyOptions {
  const custom: SessionsEditorProps = {
    editorRole: ROLE.admin,
    defaultCapacity: SESSION_LIMITS.defaultCapacity,
    eventResource: RESOURCE.events,
    sessionResource: RESOURCE.sessions,
    listAction: ACTION.eventSessions,
    createAction: ACTION.new,
    editAction: ACTION.edit,
  };

  return {
    type: 'string',
    components: { edit: components.SessionsEditor, show: components.SessionsEditor },
    custom,
  };
}

export function eventProperties(components: Components): Record<string, PropertyOptions> {
  return describedProperties(RESOURCE.events, {
    name: { isTitle: true },
    description: { type: 'textarea' },
    status: statusProperty(components, EVENT_STATUSES),
    session_count: { type: 'number' },
    banner: bannerProperty(components),
    sessions: sessionsProperty(components),
    assistant: assistantProperty(components, RESOURCE.events),
  });
}
