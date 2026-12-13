import { z } from 'zod';
import { HTTP_STATUS } from '../../../shared/constants/http.constants.js';
import { AppError } from '../../../shared/errors/app-error.js';
import { AI_LIMITS, AI_MESSAGES } from '../ai.constants.js';
import type { AiClient, AiPrompt, GeminiOptions } from '../ai.types.js';

const responseSchema = z.object({
  candidates: z
    .array(
      z.object({
        content: z.object({ parts: z.array(z.object({ text: z.string().optional() })) }),
      }),
    )
    .min(1),
});

function unavailable(message: string, cause?: unknown): AppError {
  return new AppError('AI_PROVIDER_UNAVAILABLE', message, { cause });
}

function requestBody({ system, question }: AiPrompt): string {
  return JSON.stringify({
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [{ text: question }] }],
    generationConfig: {
      maxOutputTokens: AI_LIMITS.outputTokens,
      temperature: AI_LIMITS.temperature,
    },
  });
}

function assertSuccess(response: Response): void {
  if (response.status === HTTP_STATUS.TOO_MANY_REQUESTS) {
    throw unavailable(AI_MESSAGES.quota);
  }

  if (!response.ok) {
    const cause = new Error(`Gemini responded with HTTP ${response.status}`);

    throw unavailable(AI_MESSAGES.unavailable, cause);
  }
}

async function readAnswer(response: Response): Promise<string> {
  const body: unknown = await response.json().catch(() => null);
  const parsed = responseSchema.safeParse(body);
  const parts = parsed.data?.candidates[0]?.content.parts ?? [];

  const answer = parts
    .map((part) => part.text ?? '')
    .join('')
    .trim();

  if (!answer) {
    throw unavailable(AI_MESSAGES.noAnswer, parsed.error);
  }

  return answer;
}

/** One request, no retries: retrying an exhausted free quota only makes it worse. */
export function createGeminiClient(options: GeminiOptions): AiClient {
  const send = options.fetch ?? fetch;
  const model = encodeURIComponent(options.model);
  const url = `${options.baseUrl}/models/${model}:generateContent`;

  const request = async (prompt: AiPrompt) => {
    try {
      const response = await send(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': options.apiKey },
        body: requestBody(prompt),
        signal: AbortSignal.timeout(options.timeoutMs),
      });

      return response;
    } catch (error) {
      throw unavailable(AI_MESSAGES.timeout, error);
    }
  };

  return {
    async generate(prompt) {
      const response = await request(prompt);
      assertSuccess(response);

      const answer = await readAnswer(response);

      return answer;
    },
  };
}
