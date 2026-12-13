import { Box, H2, Link, Text } from '@adminjs/design-system';
import { ApiClient, useNotice } from 'adminjs';
import React, { useEffect, useRef, useState } from 'react';
import type { DashboardData } from '../admin.types.js';

const api = new ApiClient();

/** Content comes from the server, so it follows the same role policy as everything else. */
export default function Dashboard() {
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const notify = useNotice();
  // useNotice returns a new function on every render; as an effect dependency it would refetch
  // endlessly, so effects reach it through a ref.
  const notifyRef = useRef(notify);
  notifyRef.current = notify;

  useEffect(() => {
    void api
      .getDashboard()
      .then(({ data }) => setDashboard(data as DashboardData))
      .catch(() => {
        notifyRef.current({ message: 'The dashboard could not be loaded.', type: 'error' });
      });
  }, []);

  return (
    <Box variant="white" m="xl">
      <H2>Event Registration</H2>
      <Text mb="lg">{dashboard?.message}</Text>
      <Box flex style={{ gap: 24 }}>
        {dashboard?.links.map((link) => (
          <Link key={link.href} href={link.href}>
            {link.label}
          </Link>
        ))}
      </Box>
    </Box>
  );
}
