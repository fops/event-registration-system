import { EventEmitter } from 'node:events';
import { pino } from 'pino';
import { describe, expect, it, vi } from 'vitest';
import { registerProcessHandlers } from '../../src/shared/observability/process-handlers.js';

function setup() {
  const lines: string[] = [];
  const target = new EventEmitter();
  const shutdown = vi.fn();
  const log = pino({}, { write: (line: string) => lines.push(line) });
  registerProcessHandlers(target, log, shutdown);

  return { lines, target, shutdown };
}

describe('process handlers', () => {
  it.each(['unhandledRejection', 'uncaughtException'])('logs a %s and exits non-zero', (event) => {
    const { lines, target, shutdown } = setup();
    target.emit(event, new Error('boom'));
    expect(lines.join('')).toContain('boom');
    expect(shutdown).toHaveBeenCalledWith(event, 1);
  });

  it('shuts down cleanly on SIGTERM', () => {
    const { target, shutdown } = setup();
    target.emit('SIGTERM');
    expect(shutdown).toHaveBeenCalledWith('SIGTERM', 0);
  });
});
