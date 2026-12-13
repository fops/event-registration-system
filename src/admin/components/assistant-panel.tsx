import { Box, Button, Icon, Input, Text } from '@adminjs/design-system';
import type { BasePropertyProps } from 'adminjs';
import axios from 'axios';
import React, { type FormEvent, useState } from 'react';
import type { AssistantProps } from '../admin.types.js';

const TITLE = 'AI assistant';
const SUGGESTIONS = ['Which fields are required?', 'How do I fill in this form?'];

type Exchange = { question: string; answer: string };

/** "What does this field mean?" The answer is rendered as plain text, never as HTML. */
export default function AssistantPanel({ property }: BasePropertyProps) {
  const { resource, endpoint, maxLength } = property.custom as unknown as AssistantProps;
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [exchange, setExchange] = useState<Exchange | null>(null);
  const [busy, setBusy] = useState(false);

  const ask = async (asked: string) => {
    if (!asked.trim() || busy) {
      return;
    }

    setBusy(true);
    setQuestion('');
    setExchange({ question: asked, answer: '' });

    try {
      const { data } = await axios.post(endpoint, { resource, question: asked });
      setExchange({ question: asked, answer: data.answer });
    } catch (error) {
      const failure = error as { response?: { data?: { error?: { message?: string } } } };
      const answer = failure.response?.data?.error?.message ?? 'The assistant is unavailable.';

      setExchange({ question: asked, answer });
    } finally {
      setBusy(false);
    }
  };

  // The panel sits inside the record form, so Enter must not submit that form.
  const askOnEnter = (event: React.KeyboardEvent) => {
    if (event.key === 'Enter') {
      (event as unknown as FormEvent).preventDefault();
      void ask(question);
    }
  };

  if (!open) {
    return (
      <Box mb="lg">
        <Button type="button" variant="outlined" color="primary" onClick={() => setOpen(true)}>
          <Icon icon="MessageCircle" />
          Ask the AI assistant
        </Button>
      </Box>
    );
  }

  return (
    <Box mb="xl" p="lg" border="default" bg="primary20" data-testid="assistant">
      <Box style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text fontWeight="bold" fontSize="lg">
          <Icon icon="MessageCircle" mr="default" />
          {TITLE}
        </Text>
        <Button type="button" variant="text" size="sm" onClick={() => setOpen(false)}>
          Close
        </Button>
      </Box>
      <Text mb="default" color="grey60">
        Ask what a field means or how to fill in this form. Do not include personal data.
      </Text>

      {exchange && (
        <Box mb="default" aria-live="polite">
          <Text fontWeight="bold">You</Text>
          <Text mb="default">{exchange.question}</Text>
          <Box bg="white" p="default" border="default">
            <Text fontWeight="bold">{TITLE}</Text>
            <Text style={{ whiteSpace: 'pre-wrap' }}>{exchange.answer || 'Thinking...'}</Text>
          </Box>
        </Box>
      )}

      <Box mb="default" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {SUGGESTIONS.map((suggestion) => (
          <Button
            key={suggestion}
            type="button"
            size="sm"
            variant="outlined"
            disabled={busy}
            onClick={() => ask(suggestion)}
          >
            {suggestion}
          </Button>
        ))}
      </Box>
      <Box style={{ display: 'flex', gap: 8 }}>
        <Input
          value={question}
          maxLength={maxLength}
          aria-label="Your question"
          style={{ flex: 1 }}
          placeholder="What does capacity mean?"
          onChange={(event: React.ChangeEvent<HTMLInputElement>) => setQuestion(event.target.value)}
          onKeyDown={askOnEnter}
        />
        <Button
          type="button"
          variant="contained"
          color="primary"
          onClick={() => ask(question)}
          disabled={busy}
        >
          Ask
        </Button>
      </Box>
    </Box>
  );
}
