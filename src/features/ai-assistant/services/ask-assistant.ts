import { RESOURCE, ROLE } from '../../../shared/auth/policy.constants.js';
import type { Role } from '../../../shared/auth/policy.types.js';
import { AppError } from '../../../shared/errors/app-error.js';
import type { Context } from '../../../shared/types/context.types.js';
import { parse } from '../../../shared/validation/parse.js';
import { AI_MESSAGES } from '../ai.constants.js';
import { incrementDailyUsage } from '../ai.queries.js';
import { askInput } from '../ai.schema.js';
import type { AiSettings, AskInput } from '../ai.types.js';
import { buildSystemPrompt } from './build-prompt.js';

export async function askAssistant(
  { db, log }: Context,
  ai: AiSettings,
  role: Role,
  body: unknown,
): Promise<string> {
  if (!ai.client) {
    throw new AppError('AI_PROVIDER_UNAVAILABLE', AI_MESSAGES.notConfigured);
  }

  const { resource, question } = parse(askInput, body) as AskInput;

  // Users cannot see this form, so they get no description of it either.
  if (resource === RESOURCE.users && role !== ROLE.admin) {
    throw new AppError('FORBIDDEN', 'You do not have permission to do that.');
  }

  if (!(await incrementDailyUsage(db, ai.dailyBudget))) {
    throw new AppError('RATE_LIMITED', AI_MESSAGES.dailyLimit);
  }

  try {
    const system = buildSystemPrompt(resource, role);
    const answer = await ai.client.generate({ system, question });

    return answer;
  } catch (error) {
    // The question itself is deliberately not logged.
    log.warn({ err: error, resource }, 'AI provider failure');

    throw error;
  }
}
