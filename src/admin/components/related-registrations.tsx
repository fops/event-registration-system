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
import React, { useEffect, useState } from 'react';

const api = new ApiClient();
const PAGE = 50;

/** Registrations of one session, or the history of one attendee. */
export default function RelatedRegistrations({ property, record }: BasePropertyProps) {
  const [rows, setRows] = useState<RecordJSON[]>([]);
  const [total, setTotal] = useState(0);
  const notify = useNotice();
  const filterBy = String(property.custom?.filterBy);
  const id = record?.id;
  const other = filterBy === 'session_id' ? 'attendee_id' : 'session_id';

  useEffect(() => {
    if (!id) return;
    void api
      .resourceAction({
        resourceId: 'registrations',
        actionName: 'list',
        params: { [`filters.${filterBy}`]: id, perPage: PAGE },
      })
      .then(({ data }) => {
        setRows(data.records ?? []);
        setTotal(Number((data as unknown as { meta: { total: number } }).meta.total));
      })
      .catch(() => {
        notify({ message: 'Registrations could not be loaded.', type: 'error' });
      });
  }, [filterBy, id, notify]);

  return (
    <Box mb="xl">
      <Label>
        {property.custom?.title} ({total})
      </Label>
      {total === 0 ? (
        <Text>No registrations yet.</Text>
      ) : (
        <Table>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell>
                  <Link href={`/admin/resources/registrations/records/${row.id}/show`}>
                    {row.populated?.[other]?.title ?? row.params[other]}
                  </Link>
                </TableCell>
                <TableCell>{row.params.status}</TableCell>
                <TableCell>{new Date(row.params.registered_at).toLocaleString()}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {total > rows.length && (
        <Link href={`/admin/resources/registrations?filters.${filterBy}=${id}`}>
          Show all {total}
        </Link>
      )}
    </Box>
  );
}
