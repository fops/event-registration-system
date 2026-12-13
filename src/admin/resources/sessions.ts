import type { ResourceOptions } from 'adminjs';
import { registerAttendee } from '../../features/registrations/register-attendee.js';
import { countConfirmedBySession } from '../../features/registrations/seats.js';
import { createSession } from '../../features/sessions/create-session.js';
import { deleteSession } from '../../features/sessions/delete-session.js';
import { updateSession } from '../../features/sessions/update-session.js';
import {
  allowed,
  assistantProperty,
  baseActions,
  describedProperties,
  type ResourceDependencies,
  withComputed,
} from './shared.js';

export function sessionOptions({ db, helpers, components }: ResourceDependencies): ResourceOptions {
  const { record, create, remove } = helpers;

  const seats = withComputed(async (ids) => {
    if (ids.length === 0) return new Map();
    const confirmed = await countConfirmedBySession(db, ids);
    const sessions: { id: string; capacity: number }[] = await db('sessions')
      .whereIn('id', ids)
      .select('id', 'capacity');
    return new Map(
      sessions.map(({ id, capacity }) => {
        const taken = confirmed.get(id) ?? 0;
        return [id, { confirmed: taken, available: capacity - taken }];
      }),
    );
  });

  return {
    navigation: { name: 'Events', icon: 'Calendar' },
    sort: { sortBy: 'starts_at', direction: 'desc' },
    listProperties: ['title', 'event_id', 'starts_at', 'capacity', 'confirmed', 'available'],
    filterProperties: ['title', 'event_id', 'starts_at'],
    showProperties: [
      'title',
      'event_id',
      'starts_at',
      'ends_at',
      'capacity',
      'confirmed',
      'available',
      'description',
      'history',
      'assistant',
      'created_at',
    ],
    editProperties: [
      'assistant',
      'event_id',
      'title',
      'description',
      'starts_at',
      'ends_at',
      'capacity',
    ],
    properties: describedProperties('sessions', {
      title: { isTitle: true },
      description: { type: 'textarea' },
      confirmed: { type: 'number' },
      available: { type: 'number' },
      history: {
        type: 'string',
        components: { show: components.RelatedRegistrations },
        custom: { filterBy: 'session_id', title: 'Registrations' },
      },
      assistant: assistantProperty(components, 'sessions'),
    }),
    actions: {
      ...baseActions('sessions'),
      list: { isAccessible: allowed('sessions', 'list'), after: seats },
      show: { isAccessible: allowed('sessions', 'show'), after: seats },
      new: {
        isAccessible: allowed('sessions', 'new'),
        handler: create(async (ctx, input) => (await createSession(ctx, input)).id),
      },
      edit: {
        isAccessible: allowed('sessions', 'edit'),
        handler: record((ctx, id, input) => updateSession(ctx, id, input), 'Saved', {
          isForm: true,
        }),
      },
      delete: {
        isAccessible: allowed('sessions', 'delete'),
        handler: remove((ctx, id) => deleteSession(ctx, id)),
      },
      registerAttendee: {
        actionType: 'record',
        icon: 'UserPlus',
        component: components.RegisterAction,
        custom: { select: 'attendees', field: 'attendee_id' },
        isAccessible: allowed('sessions', 'registerAttendee'),
        handler: record(
          (ctx, id, input) => registerAttendee(ctx, { ...input, session_id: id }),
          'Attendee registered',
        ),
      },
    },
  };
}
