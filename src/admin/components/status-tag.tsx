import { Badge } from '@adminjs/design-system';
import React from 'react';

const GREEN = '#007d7f';
const AMBER = '#b45309';
const PURPLE = '#38314f';
const GREY = '#6b7280';
const RED = '#c20012';

/**
 * Keyed by the first word: a status, or a session's availability such as "Open, 3 left". Set as
 * colours because the theme's badge variants draw two of these the same blue.
 */
const COLOURS = {
  open: GREEN,
  published: GREEN,
  confirmed: GREEN,
  draft: AMBER,
  full: PURPLE,
  started: GREY,
  cancelled: RED,
} as const;

export function StatusTag({ value }: { value?: string }) {
  if (!value) {
    return null;
  }

  const key = value.split(',')[0]?.toLowerCase() as keyof typeof COLOURS;
  const colour = COLOURS[key] ?? GREY;

  return (
    <Badge size="sm" style={{ backgroundColor: colour, borderColor: colour, color: 'white' }}>
      {value}
    </Badge>
  );
}
