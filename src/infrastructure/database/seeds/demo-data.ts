import { faker } from '@faker-js/faker';

const DAY = 86_400_000;
const HOUR = 3_600_000;

const TOPICS = ['Cloud', 'Data', 'Design', 'Security', 'Product', 'DevOps', 'AI', 'Web', 'Mobile'];
const FORMATS = ['Summit', 'Conference', 'Days', 'Forum', 'Meetup', 'Bootcamp'];
const SESSION_KINDS = ['Keynote', 'Workshop', 'Talk', 'Panel', 'Lab', 'Clinic'];

type DemoEvent = {
  id: string;
  name: string;
  description: string;
  location: string;
  starts_at: Date;
  ends_at: Date;
  status: string;
  banner_key: string | null;
};
type DemoSession = {
  id: string;
  event_id: string;
  title: string;
  description: string;
  starts_at: Date;
  ends_at: Date;
  capacity: number;
};
type DemoRegistration = {
  id: string;
  session_id: string;
  attendee_id: string;
  status: 'confirmed' | 'cancelled';
  registered_at: Date;
  cancelled_at: Date | null;
};

export const COUNTS = { events: 80, sessionsPerEvent: 5, attendees: 2000 };

/**
 * Builds the demo data set in memory. The same reference date always yields the same rows.
 * Every row satisfies the business rules, not only the database constraints.
 */
export function buildDemoData(referenceDate: Date) {
  faker.seed(42);
  const now = referenceDate.getTime();

  const attendees = Array.from({ length: COUNTS.attendees }, (_, index) => {
    const first_name = faker.person.firstName();
    const last_name = faker.person.lastName();
    const local = `${first_name}.${last_name}.${index}`.toLowerCase().replace(/[^a-z0-9.]/g, '');
    return { id: faker.string.uuid(), first_name, last_name, email: `${local}@example.test` };
  });

  const events: DemoEvent[] = [];
  const sessions: DemoSession[] = [];
  const registrations: DemoRegistration[] = [];

  for (let index = 0; index < COUNTS.events; index += 1) {
    // Evenly spread from six months ago to six months ahead.
    const startsAt = now + Math.round((index - COUNTS.events / 2) * 4.5) * DAY + 9 * HOUR;
    const days = faker.number.int({ min: 1, max: 3 });
    const upcoming = startsAt > now;
    const roll = index % 10;
    const status = roll === 0 ? 'cancelled' : upcoming && roll <= 3 ? 'draft' : 'published';
    const topic = faker.helpers.arrayElement(TOPICS);
    const event = {
      id: faker.string.uuid(),
      name: `${topic} ${faker.helpers.arrayElement(FORMATS)} ${faker.location.city()} #${index + 1}`,
      description: faker.lorem.sentences(2),
      location: `${faker.location.city()}, ${faker.location.country()}`,
      starts_at: new Date(startsAt),
      ends_at: new Date(startsAt + (days - 1) * DAY + 9 * HOUR),
      status,
      banner_key: null,
    };
    events.push(event);

    for (let slot = 0; slot < COUNTS.sessionsPerEvent; slot += 1) {
      const sessionStart = startsAt + (slot % days) * DAY + Math.floor(slot / days) * 90 * 60_000;
      const sessionNumber = sessions.length;
      // A repeating mix of empty, fully booked and partially booked sessions.
      const fill = sessionNumber % 10 === 0 ? 'empty' : sessionNumber % 7 === 0 ? 'full' : 'part';
      const open = status !== 'draft';
      const confirmed = !open || fill === 'empty' ? 0 : faker.number.int({ min: 10, max: 38 });
      const cancelled = confirmed === 0 ? 0 : faker.number.int({ min: 0, max: 6 });
      const capacity =
        fill === 'full' && confirmed > 0
          ? confirmed
          : confirmed + faker.number.int({ min: 5, max: 60 });
      const session = {
        id: faker.string.uuid(),
        event_id: event.id,
        title: `${faker.helpers.arrayElement(SESSION_KINDS)}: ${faker.company.catchPhrase()}`,
        description: faker.lorem.sentence(),
        starts_at: new Date(sessionStart),
        ends_at: new Date(sessionStart + HOUR),
        capacity,
      };
      sessions.push(session);

      const latest = Math.min(now, sessionStart) - HOUR;
      faker.helpers.arrayElements(attendees, confirmed + cancelled).forEach((attendee, seat) => {
        const registeredAt = latest - faker.number.int({ min: DAY, max: 60 * DAY });
        const isCancelled = seat >= confirmed;
        registrations.push({
          id: faker.string.uuid(),
          session_id: session.id,
          attendee_id: attendee.id,
          status: isCancelled ? 'cancelled' : 'confirmed',
          registered_at: new Date(registeredAt),
          cancelled_at: isCancelled ? new Date(registeredAt + DAY / 2) : null,
        });
      });
    }
  }

  return { attendees, events, sessions, registrations };
}
