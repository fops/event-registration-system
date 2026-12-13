import { Box, Button, FormGroup, Label, SelectAsync } from '@adminjs/design-system';
import { type ActionProps, ApiClient, useNotice } from 'adminjs';
import React, { useState } from 'react';
import { useNavigate } from 'react-router';
import type { RegisterProps } from '../admin.types.js';

const api = new ApiClient();

type Option = { value: string; label: string };

/** "Register" shortcut from an attendee (pick a session) or a session (pick an attendee). */
export default function RegisterAction({ action, resource, record }: ActionProps) {
  const [selected, setSelected] = useState<Option | null>(null);
  const [busy, setBusy] = useState(false);
  const notify = useNotice();
  const navigate = useNavigate();
  const { select, field } = action.custom as unknown as RegisterProps;

  const loadOptions = async (query: string): Promise<Option[]> => {
    const found = await api.searchRecords({ resourceId: select, query }).catch(() => {
      notify({ message: 'The list could not be loaded.', type: 'error' });

      return [];
    });

    return found.map((item) => {
      const detail =
        select === 'sessions'
          ? new Date(item.params.starts_at).toLocaleString()
          : item.params.email;

      return { value: item.id, label: `${item.title} (${detail})` };
    });
  };

  const submit = async () => {
    if (!selected) {
      return;
    }

    setBusy(true);

    try {
      const { data } = await api.recordAction({
        resourceId: resource.id,
        actionName: action.name,
        recordId: record?.id ?? '',
        method: 'post',
        data: { [field]: selected.value },
      });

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
      <FormGroup>
        <Label>{select === 'sessions' ? 'Session' : 'Attendee'}</Label>
        <SelectAsync
          value={selected}
          loadOptions={loadOptions}
          defaultOptions
          onChange={(option: Option | null) => setSelected(option)}
        />
      </FormGroup>
      <Button variant="contained" color="primary" onClick={submit} disabled={!selected || busy}>
        Register
      </Button>
    </Box>
  );
}
