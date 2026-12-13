import { z } from 'zod';
import { AppError } from '../../shared/errors/app-error.js';
import type { AiClient } from './ai-client.js';

const MAX_OUTPUT_TOKENS = 800;

const responseSchema = z.object({
  candidates: z
    .array(
      z.object({
        content: z.object({ parts: z.array(z.object({ text: z.string().optional() })) }),
      }),
    )
    .min(1),
});

const unavailable = (message: string, cause?: unknown) =>
  new AppError('AI_PROVIDER_UNAVAILABLE', message, { cause });

/** One request, no retries: retrying an exhausted free quota only makes it worse. */
export function createGeminiClient(options: {
  apiKey: string;
  model: string;
  timeoutMs: number;
  fetch?: typeof fetch;
}): AiClient {
  const send = options.fetch ?? fetch;
  const model = encodeURIComponent(options.model);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  return {
    async generate({ system, question }) {
      let response: Response;
      try {
        response = await send(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': options.apiKey },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: [{ role: 'user', parts: [{ text: question }] }],
            generationConfig: { maxOutputTokens: MAX_OUTPUT_TOKENS, temperature: 0.2 },
          }),
          signal: AbortSignal.timeout(options.timeoutMs),
        });
      } catch (error) {
        throw unavailable('The assistant did not respond in time. Please try again.', error);
      }

      if (response.status === 429) {
        throw unavailable('The free AI quota is used up for now. Please try again later.');
      }
      if (!response.ok) {
        const cause = new Error(`Gemini responded with HTTP ${response.status}`);
        throw unavailable('The assistant is unavailable right now.', cause);
      }

      const parsed = responseSchema.safeParse(await response.json().catch(() => null));
      const answer = parsed.data?.candidates[0]?.content.parts
        .map((part) => part.text ?? '')
        .join('')
        .trim();
      if (!answer) throw unavailable('The assistant could not produce an answer.', parsed.error);
      return answer;
    },
  };
}
