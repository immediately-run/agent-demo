// package.json edits made in the browser are SESSION-ONLY by design
// (BOOT_SCAFFOLDING_SPEC §3.4, §7): the bundler runs the edited copy for this
// session, the next mount evicts it, and the Source panel never commits it. So an
// agent that adds a dependency or changes `requests` here has changed nothing the
// user keeps. The field test (2026-12-22) found the agent believing otherwise. The
// tools that touch package.json say so in their result, every time.

export const PACKAGE_JSON_SESSION_NOTE =
  'Note: package.json edits run for this session only and cannot be committed from immediately.run; ' +
  'dependency and `requests` changes must be made on GitHub. Tell the user which change to make there, ' +
  'and prefer code that needs no new dependency.';

/** Append the note to a successful result. */
export const withSessionNote = (content: string): string => `${content}\n\n${PACKAGE_JSON_SESSION_NOTE}`;
