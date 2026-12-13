import type { Filter } from 'adminjs';
import type { Knex } from 'knex';
import { isSupportedDate } from '../shared/validation/parse.js';
import { NUL_CHARACTER } from '../shared/validation/validation.constants.js';
import { MAX_DATABASE_INTEGER, UUID_PATTERN } from './admin.constants.js';

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

function validDate(value: unknown): Date | undefined {
  if (typeof value !== 'string' || value === '') {
    return undefined;
  }

  const date = new Date(value);
  const isUsable = !Number.isNaN(date.getTime()) && isSupportedDate(date);

  return isUsable ? date : undefined;
}

/** Whether PostgreSQL can compare the column with the text a user typed into a filter. */
function isComparable(type: string, value: string): boolean {
  if (value.includes(NUL_CHARACTER)) {
    return false;
  }

  if (type === 'uuid' || type === 'reference') {
    return UUID_PATTERN.test(value);
  }

  if (type === 'boolean') {
    return value === 'true' || value === 'false';
  }

  if (type === 'number') {
    const number = Number(value);

    return Number.isInteger(number) && Math.abs(number) <= MAX_DATABASE_INTEGER;
  }

  return true;
}

function applyDateRange(
  query: Knex.QueryBuilder,
  column: string,
  range: { from?: unknown; to?: unknown },
): void {
  const from = validDate(range.from);
  const to = validDate(range.to);

  if (from) {
    query.where(column, '>=', from);
  }

  if (to) {
    query.where(column, '<=', to);
  }
}

/** Adds the filters for allowlisted columns only, so a hidden column cannot be probed. */
export function applyFilters(
  query: Knex.QueryBuilder,
  filter: Filter | undefined,
  queryable: string[],
): Knex.QueryBuilder {
  for (const [column, element] of Object.entries(filter?.filters ?? {})) {
    if (!queryable.includes(column)) {
      continue;
    }

    const { property, value } = element;
    const type = property.type();
    const isDate = type === 'date' || type === 'datetime';

    if (isDate && typeof value === 'object') {
      applyDateRange(query, column, value);
    } else if (typeof value !== 'string' || !isComparable(type, value)) {
      // A value that cannot match anything must not reach the database as an error.
      query.whereRaw('false');
    } else if (type === 'string' && !property.availableValues()) {
      query.whereILike(column, `%${escapeLike(value)}%`);
    } else {
      query.where(column, value);
    }
  }

  return query;
}
