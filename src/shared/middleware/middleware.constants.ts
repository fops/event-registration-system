const BYTES_PER_KILOBYTE = 1_024;

/** Admin forms are small and never carry files. */
export const MAX_FORM_BYTES = 100 * BYTES_PER_KILOBYTE;

/** Formidable fails on the first file byte beyond this, so effectively no file is accepted. */
export const MAX_FORM_FILE_BYTES = 1;

export const REQUEST_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;
export const REQUEST_ID_HEADER = 'x-request-id';
