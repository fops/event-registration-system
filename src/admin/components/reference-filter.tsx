import { FormGroup } from '@adminjs/design-system';
import { type FilterPropertyProps, PropertyLabel } from 'adminjs';
import React, { useState } from 'react';
import { type Option, searchOptions, TaggedSelect } from './tagged-select.js';

/** The AdminJS reference filter, with tagged options. */
export default function ReferenceFilter({ property, filter, onChange }: FilterPropertyProps) {
  const [options, setOptions] = useState<Option[]>([]);
  const value = String(filter[property.path] ?? '');

  const load = async (query: string) => {
    const found = await searchOptions(String(property.reference), query);
    setOptions(found);

    return found;
  };

  return (
    <FormGroup>
      <PropertyLabel property={property} filter />
      <TaggedSelect
        variant="filter"
        value={options.find((option) => option.value === value) ?? null}
        loadOptions={load}
        onChange={(option) => onChange(property.path, option?.value ?? '')}
        isClearable
      />
    </FormGroup>
  );
}
