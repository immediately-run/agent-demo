// A bound on a wait the user is sitting behind. `run()` awaits store work (the
// boot replay that decides whether the conversation was interrupted, the run
// lease) before it shows anything; when one of those never settles, Run looks
// dead: the prompt stays, nothing is appended, no request goes out. Bounding the
// wait turns that into a message the user can act on.
//
// The awaited promise is not cancelled (nothing here can cancel store I/O); a late
// rejection is swallowed so it cannot surface as an unhandled rejection after the
// caller has moved on, and its own `.catch` sinks are unaffected.

/** Resolve `'settled'` when `p` settles (either way) within `ms`, else `'timeout'`. */
export function settleWithin(p: Promise<unknown>, ms: number): Promise<'settled' | 'timeout'> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve('timeout'), ms);
    p.then(
      () => {
        clearTimeout(timer);
        resolve('settled');
      },
      () => {
        clearTimeout(timer);
        resolve('settled');
      },
    );
  });
}
