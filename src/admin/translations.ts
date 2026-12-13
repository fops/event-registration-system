export const translations = {
  en: {
    resources: {
      events: {
        actions: {
          publish: 'Publish',
          cancelEvent: 'Cancel event',
          bulkPublish: 'Publish selected',
        },
        properties: { session_count: 'Sessions', starts_at: 'Starts', ends_at: 'Ends' },
      },
      sessions: {
        actions: { registerAttendee: 'Register attendee' },
        properties: {
          event_id: 'Event',
          starts_at: 'Starts',
          ends_at: 'Ends',
          confirmed: 'Confirmed',
          available: 'Seats left',
          history: 'Registrations',
        },
      },
      attendees: {
        actions: { register: 'Register for session' },
        properties: { full_name: 'Name', history: 'Registration history' },
      },
      registrations: {
        actions: { cancelRegistration: 'Cancel registration', reactivate: 'Reactivate' },
        properties: { session_id: 'Session', attendee_id: 'Attendee' },
      },
      users: {
        actions: { resetPassword: 'Reset password' },
        properties: { is_active: 'Active' },
      },
    },
  },
};
