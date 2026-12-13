/**
 * Describes every form field and workflow. AdminJS shows the descriptions as help text and the
 * assistant receives the same entries as its only source of truth.
 */
export type FieldMetadata = {
  description: string;
  required: boolean;
  allowed?: string;
  rules?: string;
};

export type ResourceMetadataEntry = {
  summary: string;
  adminOnlyWrites: boolean;
  fields: Record<string, FieldMetadata>;
  workflows: string[];
};

export type ResourceId = 'events' | 'sessions' | 'attendees' | 'registrations' | 'users';

export const RESOURCE_METADATA: Record<ResourceId, ResourceMetadataEntry> = {
  events: {
    summary: 'A conference or meetup. It contains sessions that attendees register for.',
    adminOnlyWrites: true,
    fields: {
      name: {
        description: 'Public name of the event.',
        required: true,
        rules: 'Up to 200 characters.',
      },
      description: { description: 'What the event is about.', required: false },
      location: { description: 'Venue or city.', required: true, rules: 'Up to 200 characters.' },
      starts_at: { description: 'When the event begins, in your local time.', required: true },
      ends_at: {
        description: 'When the event ends.',
        required: true,
        rules: 'Must be after the start. Every session must stay inside the event dates.',
      },
      status: {
        description: 'Lifecycle state. It is changed with the Publish and Cancel buttons.',
        required: true,
        allowed: 'draft, published, cancelled',
        rules:
          'draft can be published or cancelled; published can be cancelled; cancelled is final.',
      },
      banner: {
        description: 'Image shown for the event.',
        required: false,
        allowed: 'JPEG, PNG or WebP',
        rules: 'At most 5 MB. Uploading replaces the current banner immediately.',
      },
      sessions: {
        description: 'Sessions of this event, editable inline. Each row is saved on its own.',
        required: false,
        rules: 'Publishing requires at least one session.',
      },
    },
    workflows: [
      'Create a draft event, add sessions on its edit page, then press Publish.',
      'Publish several drafts at once: tick them in the list and choose Publish selected.',
      'Publishing fails if the event has no sessions or has already ended.',
      'Cancelling stops new registrations. Existing registrations are kept as history.',
      'Only draft events without sessions can be deleted.',
    ],
  },
  sessions: {
    summary: 'A scheduled talk or workshop inside one event, with a limited number of seats.',
    adminOnlyWrites: true,
    fields: {
      event_id: {
        description: 'The event this session belongs to.',
        required: true,
        rules: 'Cannot be changed after the session is created.',
      },
      title: {
        description: 'Name of the session.',
        required: true,
        rules: 'Up to 200 characters.',
      },
      description: { description: 'What the session covers.', required: false },
      starts_at: {
        description: 'When the session begins.',
        required: true,
        rules: 'Not before the event starts. Registration closes at this time.',
      },
      ends_at: {
        description: 'When the session ends.',
        required: true,
        rules: 'After the start and not after the event ends.',
      },
      capacity: {
        description: 'Number of seats.',
        required: true,
        allowed: 'Whole number from 1 to 100000',
        rules: 'Cannot be lower than the number of confirmed registrations.',
      },
    },
    workflows: [
      'Available seats are capacity minus confirmed registrations.',
      'A session with any registration history cannot be deleted.',
    ],
  },
  attendees: {
    summary: 'A person who attends sessions. Attendees are not admin users and cannot log in.',
    adminOnlyWrites: false,
    fields: {
      first_name: { description: 'Given name.', required: true, rules: 'Up to 100 characters.' },
      last_name: { description: 'Family name.', required: true, rules: 'Up to 100 characters.' },
      email: {
        description: 'Contact email address.',
        required: true,
        rules: 'Unique among attendees. Stored in lowercase.',
      },
    },
    workflows: [
      'Use Register on an attendee to book a seat in a session.',
      'The attendee page lists their registration history.',
    ],
  },
  registrations: {
    summary: 'A seat held by one attendee in one session.',
    adminOnlyWrites: false,
    fields: {
      session_id: { description: 'Session to book.', required: true },
      attendee_id: { description: 'Person taking the seat.', required: true },
      status: {
        description: 'Whether the seat is held.',
        required: true,
        allowed: 'confirmed, cancelled',
      },
    },
    workflows: [
      'Registration needs a published event, a session that has not started and a free seat.',
      'An attendee can hold only one registration per session.',
      'Cancelling frees the seat. Reactivating needs the same conditions as registering.',
      'Registrations are never deleted.',
    ],
  },
  users: {
    summary: 'Accounts that can log in to this admin interface.',
    adminOnlyWrites: true,
    fields: {
      email: { description: 'Login email.', required: true, rules: 'Unique.' },
      password: {
        description: 'Initial password.',
        required: true,
        rules: 'At least 12 characters. Use Reset password to change it later.',
      },
      role: {
        description: 'What the user may do.',
        required: true,
        allowed: 'admin (everything), staff (attendees and registrations; events are read-only)',
      },
      is_active: { description: 'Inactive users cannot log in.', required: true },
    },
    workflows: [
      'Deactivating a user or resetting a password signs that user out immediately.',
      'You cannot demote or deactivate your own account.',
    ],
  },
};

export const isResourceId = (value: string): value is ResourceId =>
  Object.hasOwn(RESOURCE_METADATA, value);
