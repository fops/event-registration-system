import { Box, Button, FormGroup, Label } from '@adminjs/design-system';
import { type ActionProps, ApiClient, useNotice } from 'adminjs';
import React, { useState } from 'react';
import { useNavigate } from 'react-router';
import type { RegisterProps } from '../admin.types.js';
import { type Option, searchOptions, TaggedSelect } from './tagged-select.js';

const api = new ApiClient();

/** "Register" shortcut from an attendee (pick a session) or a session (pick an attendee). */
export default function RegisterAction({ action, resource, record }: ActionProps) {
  const [selected, setSelected] = useState<Option | null>(null);
  const [busy, setBusy] = useState(false);
  const notify = useNotice();
  const navigate = useNavigate();
  const { select, field } = action.custom as unknown as RegisterProps;

  const loadOptions = async (query: string): Promise<Option[]> => {
    const found = await searchOptions(select, query).catch(() => {
      notify({ message: 'The list could not be loaded.', type: 'error' });

      return [];
    });

    return found.map((option) => {
      const detail =
        select === 'sessions'
          ? new Date(option.record?.params.starts_at).toLocaleString()
          : option.record?.params.email;

      return { ...option, label: `${option.label} (${detail})` };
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
        <TaggedSelect value={selected} loadOptions={loadOptions} onChange={setSelected} />
      </FormGroup>
      <Button variant="contained" color="primary" onClick={submit} disabled={!selected || busy}>
        Register
      </Button>
    </Box>
  );
}
