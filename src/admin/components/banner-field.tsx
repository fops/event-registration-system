import { Box, Button, Label, Text } from '@adminjs/design-system';
import { type BasePropertyProps, useCurrentAdmin, useNotice } from 'adminjs';
import axios from 'axios';
import React, { useState } from 'react';
import type { BannerProps } from '../admin.types.js';

/** Preview, replace and remove. The file is sent as a raw body, so it never touches disk. */
export default function BannerField({ property, record, where }: BasePropertyProps) {
  const { apiUrl, maxBytes, accept, editorRole } = property.custom as unknown as BannerProps;
  const [key, setKey] = useState<string | null>(record?.params?.banner_key ?? null);
  const [busy, setBusy] = useState(false);
  const [currentAdmin] = useCurrentAdmin();
  const notify = useNotice();

  if (!record?.id) {
    return <Text mb="xl">Save the event first, then add a banner.</Text>;
  }

  const url = `${apiUrl}/${record.id}`;
  const editable =
    where === 'edit' && currentAdmin?.role === editorRole && record.params.status !== 'cancelled';

  const run = async (request: () => Promise<string | null>, done: string) => {
    setBusy(true);

    try {
      setKey(await request());
      notify({ message: done, type: 'success' });
    } catch (error) {
      const failure = error as { response?: { data?: { error?: { message?: string } } } };
      const message = failure.response?.data?.error?.message ?? 'The banner could not be changed.';

      notify({ message, type: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const upload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';

    if (!file) {
      return;
    }

    if (file.size > maxBytes) {
      notify({ message: 'The banner must be 5 MB or smaller.', type: 'error' });

      return;
    }

    void run(async () => {
      const headers = { 'content-type': file.type || 'application/octet-stream' };
      const response = await axios.put(url, file, { headers });

      return response.data.banner_key;
    }, 'Banner updated');
  };

  const remove = () => {
    return run(async () => {
      await axios.delete(url);

      return null;
    }, 'Banner removed');
  };

  return (
    <Box mb="xl">
      <Label>Banner</Label>
      {key ? (
        <img
          src={`${url}?v=${encodeURIComponent(key)}`}
          alt="Event banner"
          style={{ maxWidth: '100%', maxHeight: 240, display: 'block' }}
        />
      ) : (
        <Text>No banner.</Text>
      )}
      {editable && (
        <Box mt="default">
          <input
            type="file"
            aria-label="Upload banner (JPEG, PNG or WebP, up to 5 MB)"
            accept={accept}
            onChange={upload}
            disabled={busy}
          />
          {key && (
            <Button type="button" variant="text" color="danger" onClick={remove} disabled={busy}>
              Remove banner
            </Button>
          )}
        </Box>
      )}
    </Box>
  );
}
