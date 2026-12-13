import { Box, Button, Input, Label, Text } from '@adminjs/design-system';
import { ApiClient, type BasePropertyProps, useCurrentAdmin, useNotice } from 'adminjs';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { SessionsEditorProps } from '../admin.types.js';

const api = new ApiClient();

const MILLISECONDS_PER_MINUTE = 60_000;
/** Length of "YYYY-MM-DDTHH:mm". */
const INPUT_VALUE_LENGTH = 16;

type Session = {
  id?: string;
  title: string;
  starts_at: string;
  ends_at: string;
  capacity: string;
  confirmed: number;
  /** The stored timestamps, or the event's own for a new row. */
  original: { starts_at: string; ends_at: string };
  /** Edited since it was loaded or saved. */
  dirty?: boolean;
};

type Row = Session & { key: string; errors: Record<string, { message: string }> };

const COLUMNS = [
  { name: 'title', label: 'Title', type: 'text', width: '2fr' },
  { name: 'starts_at', label: 'Starts', type: 'datetime-local', width: '1.5fr' },
  { name: 'ends_at', label: 'Ends', type: 'datetime-local', width: '1.5fr' },
  { name: 'capacity', label: 'Capacity', type: 'number', width: '0.7fr' },
] as const;
const GRID = `${COLUMNS.map((column) => column.width).join(' ')} 0.6fr 0.8fr`;

// <input type="datetime-local"> works in local time; the server stores UTC.
const toLocalInput = (iso: string) => {
  const date = new Date(iso);

  const localTime = date.getTime() - date.getTimezoneOffset() * MILLISECONDS_PER_MINUTE;

  return new Date(localTime).toISOString().slice(0, INPUT_VALUE_LENGTH);
};
const toIso = (local: string) => (local ? new Date(local).toISOString() : '');

/*
 * The input holds whole minutes only. An untouched field is sent back exactly as stored;
 * otherwise a time with seconds would move earlier and could fall outside the event.
 */
const unchangedOrNew = (local: string, original: string | undefined) =>
  original && toLocalInput(original) === local ? original : toIso(local);

const toRow = (session: Record<string, unknown>): Row => ({
  key: String(session.id),
  id: String(session.id),
  title: String(session.title),
  starts_at: toLocalInput(String(session.starts_at)),
  ends_at: toLocalInput(String(session.ends_at)),
  capacity: String(session.capacity),
  confirmed: Number(session.confirmed),
  original: { starts_at: String(session.starts_at), ends_at: String(session.ends_at) },
  errors: {},
});

/**
 * The stored sessions, except that rows with unsaved edits keep what was typed. The row just saved
 * takes the stored version. Rows not created yet stay at the end.
 */
const merge = (current: Row[], stored: Row[], savedKey?: string): Row[] => [
  ...stored.map((fresh) => {
    const edited = current.find((row) => row.key === fresh.key && row.dirty);

    return edited && fresh.key !== savedKey ? { ...edited, confirmed: fresh.confirmed } : fresh;
  }),
  ...current.filter((row) => !row.id),
];

/** Inline create and edit of an event's sessions. Each row is validated and saved on its own. */
export default function SessionsEditor({ property, record, where }: BasePropertyProps) {
  const custom = property.custom as unknown as SessionsEditorProps;
  const { editorRole, defaultCapacity, eventResource, sessionResource } = custom;
  const { listAction, createAction, editAction } = custom;
  const [rows, setRows] = useState<Row[]>([]);
  const [saving, setSaving] = useState<ReadonlySet<string>>(new Set());
  const [currentAdmin] = useCurrentAdmin();
  const notify = useNotice();
  // useNotice returns a new function on every render; as an effect dependency it would refetch
  // endlessly, so effects reach it through a ref.
  const notifyRef = useRef(notify);
  notifyRef.current = notify;
  const eventId = record?.id;

  const load = useCallback(
    async (savedKey?: string) => {
      if (!eventId) {
        return;
      }

      const { data } = await api.recordAction({
        resourceId: eventResource,
        recordId: eventId,
        actionName: listAction,
      });
      const sessions = (data as unknown as { sessions: Record<string, unknown>[] }).sessions;
      setRows((current) => merge(current, sessions.map(toRow), savedKey));
    },
    [eventId, eventResource, listAction],
  );

  useEffect(() => {
    load().catch(() => {
      notifyRef.current({ message: 'Sessions could not be loaded.', type: 'error' });
    });
  }, [load]);

  if (!eventId) {
    return <Text mb="xl">Save the event first, then add its sessions here.</Text>;
  }

  const editable =
    where === 'edit' && currentAdmin?.role === editorRole && record.params.status !== 'cancelled';

  const change = (key: string, name: string, value: string) =>
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, [name]: value, dirty: true } : row)),
    );

  const addRow = () =>
    setRows((current) => [
      ...current,
      {
        key: `new-${Date.now()}`,
        title: '',
        starts_at: toLocalInput(record.params.starts_at),
        ends_at: toLocalInput(record.params.ends_at),
        capacity: String(defaultCapacity),
        confirmed: 0,
        original: { starts_at: record.params.starts_at, ends_at: record.params.ends_at },
        errors: {},
      },
    ]);

  const save = async (row: Row) => {
    setSaving((keys) => new Set(keys).add(row.key));
    const data = {
      title: row.title,
      starts_at: unchangedOrNew(row.starts_at, row.original.starts_at),
      ends_at: unchangedOrNew(row.ends_at, row.original.ends_at),
      capacity: row.capacity,
      ...(row.id ? {} : { event_id: eventId }),
    };

    try {
      const response = row.id
        ? await api.recordAction({
            resourceId: sessionResource,
            recordId: row.id,
            actionName: editAction,
            method: 'post',
            data,
          })
        : await api.resourceAction({
            resourceId: sessionResource,
            actionName: createAction,
            method: 'post',
            data,
          });
      const { notice, record: saved } = response.data;

      if (notice?.type === 'error') {
        notify(notice);
        const errors = saved?.errors ?? {};
        setRows((current) => current.map((r) => (r.key === row.key ? { ...r, errors } : r)));
      } else {
        notify({ message: 'Session saved', type: 'success' });
        setRows((current) => current.filter((r) => r.key !== row.key || r.id));
        await load(row.key);
      }
    } catch {
      notify({ message: 'The session could not be saved.', type: 'error' });
    } finally {
      setSaving((keys) => new Set([...keys].filter((key) => key !== row.key)));
    }
  };

  const grid = { display: 'grid', gridTemplateColumns: GRID, gap: 8, alignItems: 'start' };

  return (
    <Box mb="xl">
      <Label>Sessions ({rows.filter((row) => row.id).length})</Label>
      <Box style={grid}>
        {COLUMNS.map((column) => (
          <Text key={column.name} fontWeight="bold">
            {column.label}
          </Text>
        ))}
        <Text fontWeight="bold">Booked</Text>
        <span />
      </Box>
      {rows.map((row) => (
        <Box key={row.key} mt="default" style={grid} data-testid="session-row">
          {COLUMNS.map((column) => (
            <Box key={column.name}>
              <Input
                type={column.type}
                aria-label={column.label}
                value={row[column.name]}
                disabled={!editable || saving.has(row.key)}
                style={{ width: '100%' }}
                onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
                  change(row.key, column.name, event.target.value)
                }
              />
              <Text color="error" fontSize="sm">
                {row.errors[column.name]?.message}
              </Text>
            </Box>
          ))}
          <Text>{row.confirmed}</Text>
          {editable ? (
            <Button
              type="button"
              size="sm"
              variant="outlined"
              disabled={saving.has(row.key)}
              onClick={() => save(row)}
            >
              {row.id ? 'Save' : 'Create'}
            </Button>
          ) : (
            <span />
          )}
        </Box>
      ))}
      {rows.length === 0 && <Text mt="default">No sessions yet.</Text>}
      {editable && (
        <Button type="button" mt="default" variant="light" onClick={addRow}>
          Add session
        </Button>
      )}
    </Box>
  );
}
