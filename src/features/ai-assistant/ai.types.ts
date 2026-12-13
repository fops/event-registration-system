import type { z } from 'zod';
import type { ResourceId } from '../../shared/auth/policy.types.js';
import type { askInput } from './ai.schema.js';

export type AiPrompt = {
  system: string;
  question: string;
};

export type AiClient = {
  generate(prompt: AiPrompt): Promise<string>;
};

export type AiSettings = {
  client: AiClient | null;
  dailyBudget: number;
};

export type GeminiOptions = {
  apiKey: string;
  model: string;
  timeoutMs: number;
  baseUrl: string;
  fetch?: typeof fetch;
};

export type AskInput = z.output<typeof askInput> & { resource: ResourceId };

export type FieldMetadata = {
  description: string;
  required: boolean;
  allowed?: string;
  rules?: string;
};

export type ResourceMetadataEntry = {
  summary: string;
  adminOnlyWrites: boolean;
  fields: Record<string, FieldMetadata>;
  workflows: string[];
};
