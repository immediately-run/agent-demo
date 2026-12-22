// The agent's system prompt, GENERATED from the live toolset + a host-authored
// platform-rules block + environment grounding (R3-221 / AHG-2). Shared by both
// surfaces (the standalone CodingAgent and the conversation Stage) so the two never
// drift.
//
// Why generated, not a static string (GAP_ANALYSIS §4):
//   (a) the old static prompt NAMED tools that may not be granted (`authoring__*`
//       "when granted") — so with the grant absent it misdescribed the toolset.
//       Now the "Available tools" section is generated from the ACTUAL merged
//       AgentTool[] the loop will send, so it never advertises a tool the app
//       didn't get.
//   (b) the old prompt never told the model the immediately.run HARD RULES (App.tsx
//       is the entry, no `import.meta`, one component per file, CSS-from-App.tsx),
//       so an in-browser agent shipped apps that pass `vite dev` but break on
//       immediately.run. These are PLATFORM INVARIANTS = host knowledge (they are
//       already trusted constants in this app's own `projectTools.ts` scaffold), so
//       the block is host-authored and ALWAYS trusted — no trust gate (F5).
//
// The actual *authority* is still the grant-filtered catalog + mount chroot
// (G12/T24), not this prose. NOTE: ingesting the *stage app's* own `CLAUDE.md` is a
// SEPARATE, trust-gated slice (R3-221c) and is deliberately NOT done here — that is
// app-authored content and a prompt-injection surface that must be fenced-as-data
// tiered by source trust; this file only ever emits HOST-authored text.

/** A tool as the prompt needs to describe it — just its name + one-line description.
 *  Structurally satisfied by `AgentTool` (name + description + input_schema). */
export interface PromptTool {
  name: string;
  description: string;
}

/** A host skill as the prompt advertises it — name + trigger, never the body. */
export interface SkillSummary {
  name: string;
  description: string;
}

/** Everything the generated prompt needs. All fields the caller can cheaply supply;
 *  none is app-authored (host/parent-owned only), so the assembled prompt carries no
 *  untrusted instruction bytes. */
export interface PromptContext {
  /** The ACTUAL merged tool list the loop will send. The "Available tools" section is
   *  generated from exactly these, so the prompt never names a tool the app lacks. */
  tools: PromptTool[];
  /** The workspace mount root the fs tools are chrooted to (env grounding). */
  workspaceRoot?: string;
  /** Current date as `YYYY-MM-DD`. Passed in (not read from `new Date()` here) so the
   *  function stays pure + deterministically testable. */
  today?: string;
  /** The route/entry currently shown, if known (host/parent-owned, untainted). Route
   *  wiring is spec'd-not-yet-exposed as a simple getter; included when a caller has it. */
  route?: string;
  /** Host-shipped skills offered to this run (R3-331): name + trigger description
   *  ONLY. Bodies are deliberately NOT in the prompt — the model pulls one with
   *  `load_skill` when it needs it, so the base prompt stays small against the
   *  R3-220 context budget. Host bytes, like everything else assembled here. */
  skills?: SkillSummary[];
}

// The host-authored immediately.run hard rules — platform invariants, NOT app bytes.
// Kept in lock-step with the `projectTools.ts` scaffold (`APP_TSX`/`MAIN_TSX` comments
// cite the same "CLAUDE.md rule 1"). Always trusted; safe to ship un-gated (F5).
const PLATFORM_RULES: string[] = [
  'immediately.run renders the DEFAULT EXPORT of `src/App.tsx` — that file is the entry point. Keep all app logic reachable from `App.tsx`.',
  '`src/main.tsx` / `index.html` are for LOCAL dev/build only and are IGNORED at runtime — never rely on them to wire up the app.',
  'NEVER use `import.meta` (e.g. `import.meta.env`, `import.meta.url`) — it is unavailable in the sandbox and will break the app.',
  'One React component per file (Fast Refresh): a component module should export only components. Put hooks/helpers/constants in their own files.',
  'Import global CSS from `App.tsx` (e.g. `import "./index.css"`), not from `main.tsx` or `index.html`.',
  'Declare every npm package you import with `add_dependency` (no install runs — it resolves on the next build). Do not hand-edit `package.json` versions.',
  'Use the immediately.run SDK (`@immediately-run/sdk`) for platform features; ordinary React/TS otherwise "just works".',
];

// Static workflow guidance (kept from the old prompt — it was good on *workflow*).
// Crucially it no longer NAMES specific optional tools (authoring__*); it refers to
// "the verify/typecheck tools when present", and the generated tool list is the
// source of truth for what actually exists.
const WORKFLOW_GUIDANCE: string[] = [
  'Explore before you edit: use `list_dir`/`glob`/`grep` and `read_file` to understand the code first.',
  'Use `write_file` for a NEW file or a full rewrite; to change part of an EXISTING file use `edit_file` (replace an exact, unique snippet) — never regenerate a large file just to add a few lines.',
  'Changing several places in ONE file is ONE `edit_file` call: pass `edits` with an entry per site. Each entry is matched against the file as it is now, so do not chain them; if any entry fails, none is applied.',
  'To rename or move a file use `move_file`, and to duplicate one use `copy_file` — never read + write + delete. To rename a symbol across files use `replace_in_files`, with `dry_run: true` first to see the blast radius.',
  'To read a file larger than one window, page it with `read_file` `offset`/`limit` and follow the `continue with offset=` notice until you have the whole file.',
  'If the task mentions a mockup, a screenshot or an asset, `read_file` it: images come back as pictures you can look at. If the tool says the model cannot view images, work from the file name and the code that references it instead of guessing at pixels.',
  'After editing, verify: run the typecheck/lint/format tools if they are in your tool list, and call `get_diagnostics` to confirm the app still builds; fix reported diagnostics before declaring the task done.',
  'If a tool returns `forbidden`, the app lacks that grant — do NOT retry it; explain what is missing instead.',
  'Prefer the platform, the SDK and plain code over new npm dependencies. A package.json edit (a dependency, or an `immediately.run.requests` entry) is kept and committed from the Source panel like any other change. A new `requests` entry takes effect only after the user commits and reloads, when they are asked to allow it: say so when you add one.',
  'Before you rely on remembered platform knowledge — an SDK export, a design token, how editing works — check whether a listed skill covers it and `load_skill` it. A skill is current; your recollection may not be.',
  'Before you say a change is done — and always before proposing a contribution — read your own work back with `git_diff` if it is in your tool list. A wrong `edit_file` still builds and still typechecks; the diff is what catches it.',
  'When the task is complete, say so plainly in one line and stop.',
];

/**
 * The PINNED PREFIX (R-ARD-17): role framing, platform rules, the workflow
 * guidance, and the date frozen at run start. No authority content — nothing
 * derived from the live catalog — so checkpointing and replaying these bytes
 * trades nothing for the cache hit. Pure + deterministic.
 */
export function buildPinnedPrefix(ctx: { today?: string }): string {
  const sections: string[] = [];
  sections.push(
    'You are a coding agent embedded in an immediately.run app. You build and edit ' +
      'web apps in the browser using the tools below.',
  );
  sections.push(
    'immediately.run platform rules (these apps break `vite dev`-passing code that ignores them):\n' +
      PLATFORM_RULES.map((r) => `- ${r}`).join('\n'),
  );
  sections.push('How to work:\n' + WORKFLOW_GUIDANCE.map((g) => `- ${g}`).join('\n'));
  // The frozen date — the one environment fact that is pure cache input. A run
  // resumed after midnight must reuse these bytes, not re-stamp Tuesday.
  if (ctx.today) sections.push(`Environment (run start):\n- Date: ${ctx.today}`);
  return sections.join('\n\n');
}

/**
 * The LIVE SUFFIX (R-ARD-17): everything derived from the live catalog — the
 * `Available tools` roster, the offered skills, the workspace root, the route.
 * Rebuilt on EVERY resume; the cache break at the pinned/live boundary is
 * accepted, not worked around (replaying a stale roster would re-assert a
 * revoked tool as available — the P3 violation R-ARD-13 forbids).
 */
export function buildLiveSuffix(ctx: {
  tools: PromptTool[];
  workspaceRoot?: string;
  route?: string;
  skills?: SkillSummary[];
}): string {
  const sections: string[] = [];
  const env: string[] = [];
  if (ctx.workspaceRoot) env.push(`- Workspace root: ${ctx.workspaceRoot} (paths you pass to file tools are relative to it)`);
  if (ctx.route) env.push(`- Current route: ${ctx.route}`);
  if (env.length) sections.push('Environment (current):\n' + env.join('\n'));

  // (a) The tool list is GENERATED from the actual toolset — never a static list.
  const toolLines = ctx.tools.length
    ? ctx.tools.map((t) => `- ${t.name}: ${firstLine(t.description)}`).join('\n')
    : '(no tools available)';
  sections.push('Available tools:\n' + toolLines);

  // (R3-331) Skill DESCRIPTIONS only — the bodies arrive via `load_skill`. The
  // section is omitted entirely when no skill is offered, so the prompt never
  // advertises an affordance the toolset does not carry.
  if (ctx.skills?.length) {
    sections.push(
      'Available skills — reference blocks you can pull in with `load_skill` when one applies. ' +
        'They are authoritative platform knowledge; prefer a skill over your own recollection:\n' +
        ctx.skills.map((s) => `- ${s.name}: ${firstLine(s.description)}`).join('\n'),
    );
  }
  return sections.join('\n\n');
}

/** Join a pinned prefix and a live suffix at the cache breakpoint (R-ARD-17).
 *  The ONE join — callers never hand-concatenate, so the boundary shape cannot
 *  drift between surfaces. */
export function composeSystemPrompt(pinned: string, live: string): string {
  return live ? pinned + '\n\n' + live : pinned;
}

/**
 * Assemble the system prompt from live context: the pinned prefix (frozen date)
 * followed by the live suffix. Pure + deterministic (no `Date.now`), so it is
 * unit-testable and the two surfaces share one source of truth. The pin/live
 * split point is a provider cache breakpoint (R-ARD-17).
 */
export function buildSystemPrompt(ctx: PromptContext): string {
  return composeSystemPrompt(
    buildPinnedPrefix({ today: ctx.today }),
    buildLiveSuffix({
      tools: ctx.tools,
      ...(ctx.workspaceRoot !== undefined ? { workspaceRoot: ctx.workspaceRoot } : {}),
      ...(ctx.route !== undefined ? { route: ctx.route } : {}),
      ...(ctx.skills !== undefined ? { skills: ctx.skills } : {}),
    }),
  );
}

/** One-line-clamp a tool description so the generated list stays scannable. */
function firstLine(desc: string): string {
  const oneLine = desc.replace(/\s+/g, ' ').trim();
  return oneLine.length > 220 ? oneLine.slice(0, 217) + '…' : oneLine;
}

/** Today's date as `YYYY-MM-DD` for env grounding (impure — call at the run site). */
export const todayIso = (): string => new Date().toISOString().slice(0, 10);
