import { z } from 'zod';
import { AppError } from '../errors/app-error.js';

export function parse<Schema extends z.ZodType>(schema: Schema, input: unknown): z.output<Schema> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;

  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) {
    fields[issue.path.join('.') || 'form'] ??= issue.message;
  }
  const summary = Object.entries(fields)
    .map(([field, message]) => `${field}: ${message}`)
    .join('; ');
  throw new AppError('VALIDATION_ERROR', summary, { fields });
}

export const uuid = z.uuid('must be a valid identifier');

/** PostgreSQL text cannot hold NUL, so reject it here rather than fail in the database. */
const text = z
  .string()
  .trim()
  .refine((value) => !value.includes('\u0000'), 'contains characters that are not allowed');

export const requiredText = (maxLength: number) =>
  text.pipe(z.string().min(1, 'is required').max(maxLength));

export const optionalText = (maxLength: number) => text.pipe(z.string().max(maxLength)).default('');

export const MIN_YEAR = 2000;
export const MAX_YEAR = 2200;

export function isSupportedDate(date: Date): boolean {
  const year = date.getUTCFullYear();
  return year >= MIN_YEAR && year <= MAX_YEAR;
}

export const email = z.string().trim().toLowerCase().pipe(z.email().max(254));

/** AdminJS sends ISO strings. Empty values must not silently become 1970. */
export const dateTime = z
  .union([z.date(), z.string().min(1, 'is required').pipe(z.coerce.date())])
  .refine(isSupportedDate, 'is outside the supported range');

export const timeRange = {
  check: (value: { starts_at: Date; ends_at: Date }) => value.starts_at < value.ends_at,
  params: { message: 'must be after the start time', path: ['ends_at'] },
};
