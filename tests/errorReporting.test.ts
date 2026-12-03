import assert from 'node:assert/strict';
import test from 'node:test';
import { reportError, installGlobalErrorReporting } from '../src/errorReporting.ts';

test('reportError adds a stable area prefix and preserves operational context', () => {
  const originalError = console.error;
  const calls: unknown[][] = [];
  console.error = (...args: unknown[]) => { calls.push(args); };
  try {
    const failure = new Error('image decode failed');
    reportError('sprite-prepare', failure, { motion: 'walk', src: 'walk.png' });
  } finally {
    console.error = originalError;
  }

  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], '[Meowbit:sprite-prepare] image decode failed');
  const details = calls[0][1] as { error: Error; motion: string; src: string };
  assert.equal(details.error.message, 'image decode failed');
  assert.equal(details.motion, 'walk');
  assert.equal(details.src, 'walk.png');
});

test('reportError converts non-Error rejections into searchable messages', () => {
  const originalError = console.error;
  let logged: unknown[] = [];
  console.error = (...args: unknown[]) => { logged = args; };
  try { reportError('native-startup', 'plugin unavailable'); }
  finally { console.error = originalError; }

  assert.equal(logged[0], '[Meowbit:native-startup] plugin unavailable');
  assert.ok((logged[1] as { error: unknown }).error instanceof Error);
});

test('global error reporting registers and removes both browser handlers', () => {
  const listeners = new Map<string, EventListener>();
  const originalWindow = globalThis.window;
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      addEventListener: (name: string, listener: EventListener) => listeners.set(name, listener),
      removeEventListener: (name: string, listener: EventListener) => {
        if (listeners.get(name) === listener) listeners.delete(name);
      },
    },
  });
  try {
    const cleanup = installGlobalErrorReporting();
    assert.deepEqual([...listeners.keys()].sort(), ['error', 'unhandledrejection']);
    cleanup();
    assert.equal(listeners.size, 0);
  } finally {
    Object.defineProperty(globalThis, 'window', { configurable: true, value: originalWindow });
  }
});
