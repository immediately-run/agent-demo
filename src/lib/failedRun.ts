// A run the provider REFUSED is failed, not interrupted (owner decision, 2026-12-22).
//
// The field test: a provider answered 4xx, the run unwound, and its journal was left
// without a run-end marker. The next time the conversation was shown, the replay
// read that as an interrupted run and offered "Resume run", which re-sent the same
// request to the same refusal. A retry cannot help a refusal. The user has to change
// the model or the prompt, so the run is closed the way "Keep the files and end the
// run" closes one: the journal is folded into the record, and nothing is offered for
// resume.
//
// Only a non-retryable code closes the run. A transient failure (rate limit, outage,
// timeout, a cut connection) keeps today's behaviour: the run stays resumable,
// because resuming it can succeed.

import type { ConversationStore } from './conversationStore';
import type { Conversation } from './conversationModel';
import { repairTranscript } from './resume';

/**
 * Host `llm:chat` error codes (site-main `providerErrors.ts` and the handler's
 * refusals) that sending the same request again cannot fix. Anything absent, including
 * an unknown code, counts as possibly transient, so the run stays resumable.
 */
export const NON_RETRYABLE_PROVIDER_CODES: ReadonlySet<string> = new Set([
  'provider-rejected-request', // 400/404/405/413/415/422: the request as sent is refused
  'provider-auth-failed', // the key is rejected
  'model-unavailable', // the chosen model is not served to this key
  'context-too-large', // already past the loop's one compaction retry
  'provider-not-configured', // no usable key (none, or every key expired)
  'provider-not-connected', // the chosen pair names a provider with no key
  'invalid-params',
  'forbidden',
  'unsupported',
]);

/** The host code an error carries, or undefined. */
const codeOf = (e: unknown): string | undefined => {
  const c = (e as { code?: unknown } | null)?.code;
  return typeof c === 'string' ? c : undefined;
};

/** Did the provider (or the host on its behalf) refuse this request for good? */
export function isNonRetryableProviderError(e: unknown): boolean {
  const code = codeOf(e);
  return code !== undefined && NON_RETRYABLE_PROVIDER_CODES.has(code);
}

/** The transcript row for a failed run: the provider's own message, then what to do. */
export function failedRunText(e: unknown): string {
  const msg = ((e as Error)?.message ?? String(e)).trim();
  return `${msg}\n\nThis run failed and will not be offered for resume: sending it again gets the same answer. Change the model or the prompt and send again.`;
}

/**
 * Close a failed run: fold its journal into the record, with the transcript repaired
 * exactly as "Keep the files and end the run" repairs it (dangling tool calls answered,
 * a trailing partial turn dropped). Afterwards a replay finds nothing interrupted.
 * Nothing to do when the journal is already empty. Returns the folded record, or null.
 */
export async function closeFailedRun(
  store: Pick<ConversationStore, 'replay' | 'fold'>,
  conv: Pick<Conversation, 'id' | 'repo'>,
  fallback: { repo?: string; repoProvider?: string },
): Promise<Conversation | null> {
  const replay = await store.replay(conv.id);
  if (replay.journalDepth === 0) return null;
  const repaired = repairTranscript({
    messages: replay.messages,
    pendingEffects: replay.pendingEffects,
    trailingPartial: replay.trailingPartial,
  });
  return store.fold(conv.id, {
    messages: repaired.messages,
    ...(conv.repo === undefined
      ? {
          ...(fallback.repo !== undefined ? { repo: fallback.repo } : {}),
          ...(fallback.repoProvider !== undefined ? { repoProvider: fallback.repoProvider } : {}),
        }
      : { repo: conv.repo }),
  });
}
