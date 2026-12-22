// Owner decision 2026-12-22: a run ended by a non-retryable provider error is FAILED,
// not interrupted. Driven through the REAL loop and the REAL store: the loop journals
// its boundaries, the client throws the error the SDK's stream raises (a StreamError:
// an Error carrying the host's `code`), and the replay is what the stage reads to
// decide whether to offer "Resume run".

import { describe, expect, it, vi } from 'vitest';

vi.mock('@immediately-run/sdk', () => ({ openSettings: vi.fn(), openLocalStore: vi.fn() }));
import { runAgent, type ModelClient } from './agentLoop';
import { createConversationStore } from './conversationStore';
import { MemFs } from './testing/memStoreFs';
import { interrupted } from './resume';
import { closeFailedRun, failedRunText, isNonRetryableProviderError, NON_RETRYABLE_PROVIDER_CODES } from './failedRun';

/** The SDK's StreamError shape (protocolStream.js): message + the host frame's code. */
const streamError = (code: string, message: string): Error => Object.assign(new Error(message), { name: 'StreamError', code });

const refusing = (e: Error): ModelClient => ({
  async createMessage() {
    throw e;
  },
});

async function failedRun(e: Error) {
  const store = createConversationStore({ recordRoot: '/settings', journalRoot: '/local', fs: new MemFs(), tabId: 'tab-test' });
  const conv = await store.create();
  await expect(
    runAgent({
      client: refusing(e),
      tools: [],
      execute: async () => ({ content: '' }),
      prompt: 'translate this',
      events: { onBoundary: async (b) => void (await store.append(conv.id, b)) },
    }),
  ).rejects.toBe(e);
  return { store, conv };
}

describe('a run the provider refused', () => {
  // The host message the effort fork's mapProviderError produces for a 400.
  const refused = streamError(
    'provider-rejected-request',
    "OpenAI refused the request (400): Unsupported parameter: 'reasoning_effort'.",
  );

  it('reads as interrupted before it is closed — the defect', async () => {
    const { store, conv } = await failedRun(refused);
    expect(interrupted(await store.replay(conv.id))).toBe(true);
  });

  it('is not interrupted once closed, and keeps the user turn in the record', async () => {
    const { store, conv } = await failedRun(refused);
    const folded = await closeFailedRun(store, conv, { repo: 'immediately-run/translate' });
    expect(folded).not.toBeNull();
    const after = await store.replay(conv.id);
    expect(after.journalDepth).toBe(0);
    expect(interrupted(after)).toBe(false);
    const record = await store.load(conv.id);
    expect(JSON.stringify(record?.messages)).toContain('translate this');
  });

  it('closing twice is harmless', async () => {
    const { store, conv } = await failedRun(refused);
    await closeFailedRun(store, conv, {});
    await expect(closeFailedRun(store, conv, {})).resolves.toBeNull();
  });
});

describe('isNonRetryableProviderError', () => {
  it('names the refusals that a retry cannot fix', () => {
    for (const code of NON_RETRYABLE_PROVIDER_CODES) expect(isNonRetryableProviderError(streamError(code, 'x'))).toBe(true);
  });

  it('keeps transient failures, aborts and unknown codes resumable', () => {
    for (const code of ['provider-rate-limited', 'provider-unavailable', 'relay-unavailable', 'timeout', 'aborted', 'unknown']) {
      expect(isNonRetryableProviderError(streamError(code, 'x'))).toBe(false);
    }
    expect(isNonRetryableProviderError(new Error('no code'))).toBe(false);
    expect(isNonRetryableProviderError(null)).toBe(false);
  });

  it('the row quotes the provider and says what to do instead of resuming', () => {
    const text = failedRunText(streamError('provider-rejected-request', 'OpenAI refused the request (400): bad param'));
    expect(text).toContain('OpenAI refused the request (400): bad param');
    expect(text).toContain('Change the model or the prompt and send again.');
  });
});
