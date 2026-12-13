import { FormGroup, FormMessage } from '@adminjs/design-system';
import { ApiClient, type BasePropertyProps, PropertyLabel } from 'adminjs';
import React, { useEffect, useState } from 'react';
import { type Option, searchOptions, TaggedSelect, toOption } from './tagged-select.js';

const api = new ApiClient();

/** The AdminJS reference field, with tagged options. */
export default function ReferenceEdit({ property, record, onChange }: BasePropertyProps) {
  const resourceId = String(property.reference);
  const selectedId: string | undefined = record?.params[property.path];
  const [picked, setPicked] = useState<Option | null>(null);
  const isLoaded = picked?.value === selectedId;
  const error = record?.errors[property.path];

  // A value that was not picked here, such as a saved one, still needs its title.
  useEffect(() => {
    if (!selectedId || isLoaded) {
      return;
    }

    void api
      .recordAction({ resourceId, recordId: selectedId, actionName: 'show' })
      .then(({ data }) => {
        if (data.record) {
          setPicked(toOption(data.record));
        }
      });
  }, [isLoaded, resourceId, selectedId]);

  const change = (option: Option | null) => {
    setPicked(option);
    onChange?.(property.path, option?.value ?? null, option?.record);
  };

  return (
    <FormGroup error={Boolean(error)}>
      <PropertyLabel property={property} />
      <TaggedSelect
        value={selectedId && isLoaded ? picked : null}
        loadOptions={(query) => searchOptions(resourceId, query)}
        onChange={change}
        isClearable
        isDisabled={property.isDisabled}
      />
      <FormMessage>{error?.message}</FormMessage>
    </FormGroup>
  );
}
