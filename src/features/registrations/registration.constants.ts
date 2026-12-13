export const REGISTRATION_STATUS = {
  confirmed: 'confirmed',
  cancelled: 'cancelled',
} as const;

export const REGISTRATION_STATUSES = [
  REGISTRATION_STATUS.confirmed,
  REGISTRATION_STATUS.cancelled,
] as const;
