import { Box, Button, H4, Text } from '@adminjs/design-system';
import { type ActionProps, ApiClient, useNotice } from 'adminjs';
import React, { useState } from 'react';
import { useNavigate } from 'react-router';

const api = new ApiClient();

/** Enough to recognise a selection without a page of titles. */
const NAMES_SHOWN = 20;

/** AdminJS triggers component-less actions with GET; this posts instead, with the CSRF token. */
export default function ConfirmAction({ action, resource, record, records }: ActionProps) {
  const [busy, setBusy] = useState(false);
  const notify = useNotice();
  const navigate = useNavigate();
  const names = (records ?? (record ? [record] : [])).map((item) => item.title);

  const confirm = async () => {
    setBusy(true);
    const target = { resourceId: resource.id, actionName: action.name, method: 'post' as const };

    try {
      const { data } = records
        ? await api.bulkAction({ ...target, recordIds: records.map((item) => item.id) })
        : await api.recordAction({ ...target, recordId: record?.id ?? '' });

      if (data.notice) {
        notify(data.notice);
      }

      if (data.redirectUrl) {
        navigate(data.redirectUrl);
      }
    } catch {
      notify({ message: 'The request failed. Please try again.', type: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box variant="white">
      <H4>{action.custom?.message}</H4>
      {names.slice(0, NAMES_SHOWN).map((name, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: titles repeat and the list is static
        <Text key={index}>{name}</Text>
      ))}
      {names.length > NAMES_SHOWN && <Text>and {names.length - NAMES_SHOWN} more</Text>}
      <Box mt="xl">
        <Button variant="contained" color="primary" onClick={confirm} disabled={busy}>
          Confirm
        </Button>{' '}
        <Button variant="text" onClick={() => navigate(-1)} disabled={busy}>
          Back
        </Button>
      </Box>
    </Box>
  );
}
