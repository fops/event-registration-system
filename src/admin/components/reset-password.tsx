import { Box, Button, FormGroup, FormMessage, Input, Label } from '@adminjs/design-system';
import { type ActionProps, ApiClient, useNotice } from 'adminjs';
import React, { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router';

const api = new ApiClient();

export default function ResetPassword({ action, resource, record }: ActionProps) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const notify = useNotice();
  const navigate = useNavigate();

  const submit = async (event: FormEvent) => {
    event.preventDefault();

    try {
      const { data } = await api.recordAction({
        resourceId: resource.id,
        actionName: action.name,
        recordId: record?.id ?? '',
        method: 'post',
        data: { password },
      });
      setError(data.record?.errors?.password?.message ?? '');

      if (data.notice) {
        notify(data.notice);
      }

      if (data.redirectUrl) {
        navigate(data.redirectUrl);
      }
    } catch {
      notify({ message: 'The request failed. Please try again.', type: 'error' });
    }
  };

  return (
    <Box as="form" variant="white" onSubmit={submit}>
      <FormGroup error={Boolean(error)}>
        <Label>New password (at least 12 characters)</Label>
        <Input
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(event: React.ChangeEvent<HTMLInputElement>) => setPassword(event.target.value)}
        />
        <FormMessage>{error}</FormMessage>
      </FormGroup>
      <Button type="submit" variant="contained" color="primary">
        Change password
      </Button>
    </Box>
  );
}
