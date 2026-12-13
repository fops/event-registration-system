import { ValueGroup } from '@adminjs/design-system';
import { type BasePropertyProps, useTranslation } from 'adminjs';
import React from 'react';
import { StatusTag } from './status-tag.js';

/** A record's status as a coloured tag, in lists and on its page. */
export default function StatusBadge({ property, record, where }: BasePropertyProps) {
  const { translateProperty } = useTranslation();
  const tag = <StatusTag value={record?.params[property.name]} />;

  if (where !== 'show') {
    return tag;
  }

  return (
    <ValueGroup label={translateProperty(property.label, property.resourceId)}>{tag}</ValueGroup>
  );
}
