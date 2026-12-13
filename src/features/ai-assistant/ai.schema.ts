import { z } from 'zod';
import { AI_LIMITS } from './ai.constants.js';
import { isResourceId } from './field-metadata.js';

export const askInput = z.object({
  resource: z.string().refine(isResourceId, 'is not a known form'),
  question: z.string().trim().min(1, 'is required').max(AI_LIMITS.questionLength),
});
