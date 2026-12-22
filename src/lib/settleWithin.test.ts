import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { settleWithin } from './settleWithin';

describe('settleWithin', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('answers settled when the promise resolves inside the bound', async () => {
    const out = settleWithin(Promise.resolve(1), 5_000);
    await vi.advanceTimersByTimeAsync(0);
    await expect(out).resolves.toBe('settled');
  });

  it('answers settled when the promise rejects inside the bound', async () => {
    const out = settleWithin(Promise.reject(new Error('EIO')), 5_000);
    await vi.advanceTimersByTimeAsync(0);
    await expect(out).resolves.toBe('settled');
  });

  it('answers timeout for a promise that never settles (the wedged replay)', async () => {
    const never = new Promise<void>(() => {});
    const out = settleWithin(never, 5_000);
    await vi.advanceTimersByTimeAsync(4_999);
    let done = false;
    void out.then(() => (done = true));
    await vi.advanceTimersByTimeAsync(0);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await expect(out).resolves.toBe('timeout');
  });

  it('clears its timer once the promise settles', async () => {
    const out = settleWithin(Promise.resolve(), 5_000);
    await vi.advanceTimersByTimeAsync(0);
    await out;
    expect(vi.getTimerCount()).toBe(0);
  });
});
