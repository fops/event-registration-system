import { Box, H2, Link, Text } from '@adminjs/design-system';
import { useCurrentAdmin } from 'adminjs';
import React from 'react';

export default function Dashboard() {
  const [currentAdmin] = useCurrentAdmin();
  const isAdmin = currentAdmin?.role === 'admin';
  return (
    <Box variant="white" m="xl">
      <H2>Event Registration</H2>
      <Text mb="lg">
        Signed in as {currentAdmin?.email} ({isAdmin ? 'Admin' : 'Staff'}).{' '}
        {isAdmin
          ? 'You can manage events, sessions, attendees, registrations and users.'
          : 'You can manage attendees and registrations. Events and sessions are read-only.'}
      </Text>
      <Box flex style={{ gap: 24 }}>
        <Link href="/admin/resources/events">Events</Link>
        <Link href="/admin/resources/sessions">Sessions</Link>
        <Link href="/admin/resources/attendees">Attendees</Link>
        <Link href="/admin/resources/registrations">Registrations</Link>
        {isAdmin && <Link href="/admin/resources/users">Users</Link>}
      </Box>
    </Box>
  );
}
