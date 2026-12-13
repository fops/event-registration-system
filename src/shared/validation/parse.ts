import { z } from 'zod';
import { AppError } from '../errors/app-error.js';
import { MAX_EMAIL_LENGTH, MAX_YEAR, MIN_YEAR, NUL_CHARACTER } from './validation.constants.js';

export function parse<Schema extends z.ZodType>(schema: Schema, input: unknown): z.output<Schema> {
  const result = schema.safeParse(input);

  if (result.success) {
    return result.data;
  }

  const fields: Record<string, string> = {};

  for (const issue of result.error.issues) {
    fields[issue.path.join('.') || 'form'] ??= issue.message;
  }

  const summary = Object.entries(fields)
    .map(([field, message]) => `${field}: ${message}`)
    .join('; ');

  throw new AppError('VALIDATION_ERROR', summary, { fields });
}

export function isSupportedDate(date: Date): boolean {
  const year = date.getUTCFullYear();

  return year >= MIN_YEAR && year <= MAX_YEAR;
}

export const uuid = z.uuid('must be a valid identifier');

/** PostgreSQL text cannot hold NUL, so reject it here rather than fail in the database. */
const text = z
  .string()
  .trim()
  .refine((value) => !value.includes(NUL_CHARACTER), 'contains characters that are not allowed');

export function requiredText(maxLength: number) {
  return text.pipe(z.string().min(1, 'is required').max(maxLength));
}

export function boundedText(maxLength: number) {
  return text.pipe(z.string().max(maxLength));
}

export function optionalText(maxLength: number) {
  return boundedText(maxLength).default('');
}

export const email = z.string().trim().toLowerCase().pipe(z.email().max(MAX_EMAIL_LENGTH));

/** AdminJS sends ISO strings. Empty values must not silently become 1970. */
export const dateTime = z
  .union([z.date(), z.string().min(1, 'is required').pipe(z.coerce.date())])
  .refine(isSupportedDate, 'is outside the supported range');

export const timeRange = {
  check: (value: { starts_at: Date; ends_at: Date }) => value.starts_at < value.ends_at,
  params: { message: 'must be after the start time', path: ['ends_at'] },
};
