import { Box, SelectAsync } from '@adminjs/design-system';
import { ApiClient, type RecordJSON } from 'adminjs';
import React from 'react';
import { StatusTag } from './status-tag.js';

const api = new ApiClient();

export type Option = { value: string; label: string; tag?: string; record?: RecordJSON };

/** A session's availability, or else the record's own status, where it has one. */
export const toOption = (record: RecordJSON): Option => ({
  value: record.id,
  label: record.title,
  tag: record.params.availability ?? record.params.status,
  record,
});

export async function searchOptions(resourceId: string, query: string): Promise<Option[]> {
  const records = await api.searchRecords({ resourceId, query });

  return records.map(toOption);
}

type TaggedSelectProps = {
  value: Option | null;
  loadOptions: (query: string) => Promise<Option[]>;
  onChange: (option: Option | null) => void;
  variant?: 'filter';
  isClearable?: boolean;
  isDisabled?: boolean;
};

/** A searchable dropdown that shows each option's tag beside its title. */
export function TaggedSelect(props: TaggedSelectProps) {
  return (
    <SelectAsync
      cacheOptions
      defaultOptions
      formatOptionLabel={(data: unknown) => {
        const { tag, label } = data as Option;

        return (
          <Box style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <StatusTag value={tag} />
            <span>{label}</span>
          </Box>
        );
      }}
      {...props}
    />
  );
}
