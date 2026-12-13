import {
  Box,
  Label,
  Link,
  Table,
  TableBody,
  TableCell,
  TableRow,
  Text,
} from '@adminjs/design-system';
import { ApiClient, type BasePropertyProps, type RecordJSON, useNotice } from 'adminjs';
import React, { useEffect, useRef, useState } from 'react';
import type { RelatedProps } from '../admin.types.js';
import { StatusTag } from './status-tag.js';

const api = new ApiClient();

/** Registrations of one session, or the history of one attendee. */
export default function RelatedRegistrations({ property, record }: BasePropertyProps) {
  const custom = property.custom as unknown as RelatedProps;
  const { title, filterBy, resource, resourceUrl, pageSize } = custom;
  const [rows, setRows] = useState<RecordJSON[]>([]);
  const [total, setTotal] = useState(0);
  const notify = useNotice();
  // useNotice returns a new function on every render; as an effect dependency it would refetch
  // endlessly, so effects reach it through a ref.
  const notifyRef = useRef(notify);
  notifyRef.current = notify;
  const id = record?.id;
  const other = filterBy === 'session_id' ? 'attendee_id' : 'session_id';

  useEffect(() => {
    if (!id) {
      return;
    }

    void api
      .resourceAction({
        resourceId: resource,
        actionName: 'list',
        params: { [`filters.${filterBy}`]: id, perPage: pageSize },
      })
      .then(({ data }) => {
        const { meta } = data as unknown as { meta: { total: number } };

        setRows(data.records ?? []);
        setTotal(Number(meta.total));
      })
      .catch(() => {
        notifyRef.current({ message: 'Registrations could not be loaded.', type: 'error' });
      });
  }, [filterBy, id, pageSize, resource]);

  return (
    <Box mb="xl">
      <Label>
        {title} ({total})
      </Label>
      {total === 0 ? (
        <Text>No registrations yet.</Text>
      ) : (
        <Table>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell>
                  <Link href={`${resourceUrl}/records/${row.id}/show`}>
                    {row.populated?.[other]?.title ?? row.params[other]}
                  </Link>
                </TableCell>
                <TableCell>
                  <StatusTag value={row.params.status} />
                </TableCell>
                <TableCell>{new Date(row.params.registered_at).toLocaleString()}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {total > rows.length && (
        <Link href={`${resourceUrl}?filters.${filterBy}=${id}`}>Show all {total}</Link>
      )}
    </Box>
  );
}
