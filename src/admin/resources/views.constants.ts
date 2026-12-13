export const EVENT_VIEWS = {
  listProperties: ['name', 'location', 'status', 'starts_at', 'session_count'],
  filterProperties: ['name', 'location', 'status', 'starts_at', 'ends_at'],
  showProperties: [
    'name',
    'status',
    'location',
    'starts_at',
    'ends_at',
    'description',
    'session_count',
    'banner',
    'sessions',
    'assistant',
    'created_at',
    'updated_at',
  ],
  editProperties: [
    'assistant',
    'name',
    'description',
    'location',
    'starts_at',
    'ends_at',
    'banner',
    'sessions',
  ],
};

export const SESSION_VIEWS = {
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
};

export const ATTENDEE_VIEWS = {
  listProperties: ['full_name', 'email', 'created_at'],
  filterProperties: ['full_name', 'email'],
  showProperties: ['first_name', 'last_name', 'email', 'history', 'assistant', 'created_at'],
  editProperties: ['assistant', 'first_name', 'last_name', 'email'],
};

export const REGISTRATION_VIEWS = {
  listProperties: ['attendee_id', 'session_id', 'status', 'registered_at'],
  filterProperties: ['session_id', 'attendee_id', 'status'],
  showProperties: ['attendee_id', 'session_id', 'status', 'registered_at', 'cancelled_at'],
  editProperties: ['assistant', 'session_id', 'attendee_id'],
};

export const USER_VIEWS = {
  listProperties: ['email', 'role', 'is_active', 'created_at'],
  filterProperties: ['email', 'role', 'is_active'],
  showProperties: ['email', 'role', 'is_active', 'created_at', 'updated_at'],
  editProperties: ['assistant', 'email', 'password', 'role', 'is_active'],
};
