export type AiClient = {
  generate(prompt: { system: string; question: string }): Promise<string>;
};
