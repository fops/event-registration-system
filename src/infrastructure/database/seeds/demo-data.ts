import { faker } from '@faker-js/faker';
import { EVENT_STATUS } from '../../../features/events/event.constants.js';
import type { EventStatus } from '../../../features/events/event.types.js';
import { REGISTRATION_STATUS } from '../../../features/registrations/registration.constants.js';
import { DAY_MS } from '../../../shared/constants/time.constants.js';
import {
  COUNTS,
  EVENT_SHAPE,
  EVENT_SPAN_DAYS,
  FAKER_SEED,
  FORMATS,
  REGISTRATION_SHAPE,
  SESSION_KINDS,
  SESSION_SHAPE,
  TOPICS,
} from './seed.constants.js';
import type { DemoAttendee, DemoEvent, DemoRegistration, DemoSession } from './seed.types.js';

function buildAttendee(_: unknown, index: number): DemoAttendee {
  const first_name = faker.person.firstName();
  const last_name = faker.person.lastName();
  const local = `${first_name}.${last_name}.${index}`.toLowerCase().replace(/[^a-z0-9.]/g, '');

  return { id: faker.string.uuid(), first_name, last_name, email: `${local}@example.test` };
}

function statusFor(index: number, isUpcoming: boolean): EventStatus {
  const position = index % EVENT_SHAPE.statusCycle;

  if (position === 0) {
    return EVENT_STATUS.cancelled;
  }

  if (isUpcoming && position <= EVENT_SHAPE.lastDraftPosition) {
    return EVENT_STATUS.draft;
  }

  return EVENT_STATUS.published;
}

function buildEvent(index: number, now: number): { event: DemoEvent; days: number } {
  const dayOffset = Math.round((index / COUNTS.events - 1 / 2) * EVENT_SPAN_DAYS);
  const startsAt = now + dayOffset * DAY_MS + EVENT_SHAPE.firstHourMs;
  const days = faker.number.int({ min: EVENT_SHAPE.minDays, max: EVENT_SHAPE.maxDays });
  const topic = faker.helpers.arrayElement(TOPICS);
  const format = faker.helpers.arrayElement(FORMATS);

  const event: DemoEvent = {
    id: faker.string.uuid(),
    name: `${topic} ${format} ${faker.location.city()} #${index + 1}`,
    description: faker.lorem.sentences(2),
    location: `${faker.location.city()}, ${faker.location.country()}`,
    starts_at: new Date(startsAt),
    ends_at: new Date(startsAt + (days - 1) * DAY_MS + EVENT_SHAPE.dayLengthMs),
    status: statusFor(index, startsAt > now),
    banner_key: null,
  };

  return { event, days };
}

/** A repeating mix of empty, fully booked and partially booked sessions. */
function seatPlan(sessionNumber: number, event: DemoEvent) {
  const isEmpty =
    event.status === EVENT_STATUS.draft || sessionNumber % SESSION_SHAPE.emptyEvery === 0;
  const confirmed = isEmpty ? 0 : faker.number.int(SESSION_SHAPE.confirmed);
  const cancelled = confirmed === 0 ? 0 : faker.number.int(SESSION_SHAPE.cancelled);
  const isFull = confirmed > 0 && sessionNumber % SESSION_SHAPE.fullEvery === 0;
  const capacity = isFull ? confirmed : confirmed + faker.number.int(SESSION_SHAPE.spareSeats);

  return { confirmed, cancelled, capacity };
}

function buildSession(event: DemoEvent, days: number, slot: number, capacity: number): DemoSession {
  const dayMs = (slot % days) * DAY_MS;
  const startsAt =
    event.starts_at.getTime() + dayMs + Math.floor(slot / days) * SESSION_SHAPE.gapMs;

  return {
    id: faker.string.uuid(),
    event_id: event.id,
    title: `${faker.helpers.arrayElement(SESSION_KINDS)}: ${faker.company.catchPhrase()}`,
    description: faker.lorem.sentence(),
    starts_at: new Date(startsAt),
    ends_at: new Date(startsAt + SESSION_SHAPE.durationMs),
    capacity,
  };
}

function buildRegistrations(
  session: DemoSession,
  attendees: DemoAttendee[],
  plan: { confirmed: number; cancelled: number },
  now: number,
): DemoRegistration[] {
  const latest =
    Math.min(now, session.starts_at.getTime()) - REGISTRATION_SHAPE.latestBeforeStartMs;
  const chosen = faker.helpers.arrayElements(attendees, plan.confirmed + plan.cancelled);

  return chosen.map((attendee, seat) => {
    const earliest = REGISTRATION_SHAPE.earliestDaysBefore * DAY_MS;
    const registeredAt = latest - faker.number.int({ min: DAY_MS, max: earliest });
    const isCancelled = seat >= plan.confirmed;
    const cancelledAt = new Date(registeredAt + REGISTRATION_SHAPE.cancelledAfterMs);

    return {
      id: faker.string.uuid(),
      session_id: session.id,
      attendee_id: attendee.id,
      status: isCancelled ? REGISTRATION_STATUS.cancelled : REGISTRATION_STATUS.confirmed,
      registered_at: new Date(registeredAt),
      cancelled_at: isCancelled ? cancelledAt : null,
    };
  });
}

/**
 * Builds the demo data set in memory. The same reference date always yields the same rows.
 * Every row satisfies the business rules, not only the database constraints.
 */
export function buildDemoData(referenceDate: Date) {
  faker.seed(FAKER_SEED);

  const now = referenceDate.getTime();
  const attendees = Array.from({ length: COUNTS.attendees }, buildAttendee);
  const events: DemoEvent[] = [];
  const sessions: DemoSession[] = [];
  const registrations: DemoRegistration[] = [];

  for (let index = 0; index < COUNTS.events; index += 1) {
    const { event, days } = buildEvent(index, now);
    events.push(event);

    for (let slot = 0; slot < COUNTS.sessionsPerEvent; slot += 1) {
      const plan = seatPlan(sessions.length, event);
      const session = buildSession(event, days, slot, plan.capacity);

      sessions.push(session);
      registrations.push(...buildRegistrations(session, attendees, plan, now));
    }
  }

  return { attendees, events, sessions, registrations };
}
