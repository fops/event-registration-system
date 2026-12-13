import { MINUTE_MS, SECOND_MS } from '../../shared/constants/time.constants.js';

export const AI_DEFAULTS = {
  baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
  model: 'gemini-3.5-flash-lite',
  dailyBudget: 200,
  timeoutMs: 10 * SECOND_MS,
} as const;

export const AI_LIMITS = {
  questionLength: 500,
  outputTokens: 800,
  temperature: 0.2,
  requestsPerUser: 5,
  userWindowMs: MINUTE_MS,
  bodySize: '4kb',
} as const;

export const AI_MESSAGES = {
  timeout: 'The assistant did not respond in time. Please try again.',
  quota: 'The free AI quota is used up for now. Please try again later.',
  unavailable: 'The assistant is unavailable right now.',
  noAnswer: 'The assistant could not produce an answer.',
  notConfigured: 'The assistant is not configured.',
  dailyLimit: 'The assistant has reached its daily limit.',
  userLimit: 'Please wait a minute before asking again.',
} as const;
