import { Box, Button, Input, Label, Text } from '@adminjs/design-system';
import type { BasePropertyProps } from 'adminjs';
import axios from 'axios';
import React, { type FormEvent, useState } from 'react';
import type { AssistantProps } from '../admin.types.js';

/** "What does this field mean?" The answer is rendered as plain text, never as HTML. */
export default function AssistantPanel({ property }: BasePropertyProps) {
  const { resource, endpoint, maxLength } = property.custom as unknown as AssistantProps;
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);

  const ask = async (event?: FormEvent) => {
    event?.preventDefault();

    if (!question.trim() || busy) {
      return;
    }

    setBusy(true);
    setAnswer('');

    try {
      const { data } = await axios.post(endpoint, { resource, question });
      setAnswer(data.answer);
    } catch (error) {
      const failure = error as { response?: { data?: { error?: { message?: string } } } };

      setAnswer(failure.response?.data?.error?.message ?? 'The assistant is unavailable.');
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <Box mb="lg">
        <Button type="button" variant="text" onClick={() => setOpen(true)}>
          Help with this form
        </Button>
      </Box>
    );
  }

  return (
    <Box mb="xl" p="lg" border="default">
      <Label>Ask about this form (do not include personal data)</Label>
      <Box flex style={{ gap: 8 }}>
        <Input
          value={question}
          maxLength={maxLength}
          style={{ flex: 1 }}
          placeholder="What does capacity mean?"
          onChange={(event: React.ChangeEvent<HTMLInputElement>) => setQuestion(event.target.value)}
          // The panel sits inside the record form, so Enter must not submit that form.
          onKeyDown={(event: React.KeyboardEvent) => event.key === 'Enter' && void ask(event)}
        />
        <Button type="button" onClick={() => ask()} disabled={busy}>
          {busy ? 'Thinking...' : 'Ask'}
        </Button>
      </Box>
      {answer && (
        <Text mt="default" style={{ whiteSpace: 'pre-wrap' }} aria-live="polite">
          {answer}
        </Text>
      )}
    </Box>
  );
}
