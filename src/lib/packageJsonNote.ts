// What a package.json edit made in the browser does (BOOT_SCAFFOLDING_SPEC §3.5,
// owner decision 2026-12-22): it runs in the preview now, survives a reload, and is
// committed from the Source panel like any other change. One thing does NOT apply
// in the session: the host reads `immediately.run.requests` from the committed
// package.json, so a new capability request takes effect only after the user
// commits and reloads, and the user is then asked to allow it (a request never
// grants itself). The field test (2026-12-22) found the agent expecting a new
// `llm:chat` request to work at once; the tools that touch package.json say what
// happens, every time.

export const PACKAGE_JSON_NOTE =
  'Note: this package.json change runs in the preview now and is saved with the user\'s other changes; ' +
  'they commit it from the Source panel. A change to `immediately.run.requests` takes effect only after it is ' +
  'committed and the app reloads, and the user is then asked to allow it. Tell the user when that applies.';

/** Append the note to a successful result. */
export const withPackageJsonNote = (content: string): string => `${content}\n\n${PACKAGE_JSON_NOTE}`;
