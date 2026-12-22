// The import check `get_diagnostics` runs over the workspace (field test 2026-12-22).
//
// `authoring:typecheck` and the host diagnostics both said the app was fine while
// the preview failed with "Cannot find module 'lucide-react' from
// '/app/src/App.tsx'": the typecheck has no node_modules to resolve a bare import
// against, and the bundler's resolution error never reached `buildErrors`. Both
// failures are visible from the files alone, before the bundler runs: a bare import
// whose package is not declared in package.json, and a declared dependency whose
// version is a dist-tag (or `*`), which the sandbox bundler cannot resolve.
//
// Read-only and confined like fsTools: it reads under `root` only, skips
// node_modules and dot-directories, and bounds the walk.

import fs from 'fs';
import type { FsLike } from './fsTools';
import { normalizePosix } from './fsTools';

export type ImportReader = Pick<FsLike, 'readFile' | 'readdir'>;

/** Where the walk stops: enough for any app the agent writes, never a wedge. */
const MAX_FILES = 400;
const SOURCE = /\.(?:[cm]?[jt]sx?)$/;
// `import … from 'x'`, `import 'x'`, `export … from 'x'`, and `import('x')`.
const SPECIFIERS = /(?:\bfrom\s*|\bimport\s*\(?\s*)(['"])([^'"\n]+)\1/g;
// Provided by the runtime, never declared (the sandbox supplies react/react-dom
// for an app that does not pin them).
const PROVIDED = new Set(['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime', 'react-dom/client']);
const DIST_TAG = /^[a-z][a-z0-9-]*$/;

/** The package a bare specifier names (`@scope/pkg/sub` → `@scope/pkg`), or null for a relative/absolute/URL one. */
export function packageOf(spec: string): string | null {
  if (spec.startsWith('.') || spec.startsWith('/') || spec.includes(':')) return null;
  const parts = spec.split('/');
  return spec.startsWith('@') ? (parts.length > 1 ? `${parts[0]}/${parts[1]}` : null) : parts[0];
}

/** Every bare package a source text imports. */
export function importedPackages(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(SPECIFIERS)) {
    const pkg = packageOf(m[2]);
    if (pkg) out.add(pkg);
  }
  return [...out];
}

/** A version the bundler cannot resolve: a dist-tag or `*` (`x` is an x-range). */
export const isUnresolvableVersion = (v: string): boolean => {
  const t = v.trim();
  return t === '*' || t === '' || (DIST_TAG.test(t) && t !== 'x');
};

/**
 * Check the workspace's imports against its package.json. Returns one line per
 * problem (empty when none); a workspace with no package.json returns no lines —
 * there is nothing to check against, and the build errors already say so.
 */
export async function checkImports(
  root: string,
  reader: ImportReader = fs.promises as unknown as ImportReader,
): Promise<string[]> {
  const base = normalizePosix(root);
  let pkg: {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
    peerDependencies?: Record<string, string>;
  };
  try {
    pkg = JSON.parse(await reader.readFile(`${base}/package.json`, 'utf8'));
  } catch {
    return [];
  }
  const declared: Record<string, string> = { ...pkg.peerDependencies, ...pkg.devDependencies, ...pkg.dependencies };
  const problems: string[] = [];
  for (const [name, v] of Object.entries(pkg.dependencies ?? {})) {
    if (typeof v === 'string' && isUnresolvableVersion(v)) {
      problems.push(
        `package.json declares ${name}@"${v}" — the runtime cannot resolve a dist-tag. Re-add it with add_dependency (it writes the exact current version) or write a semver range.`,
      );
    }
  }

  const files: string[] = [];
  const walk = async (dir: string): Promise<void> => {
    if (files.length >= MAX_FILES) return;
    let entries;
    try {
      entries = await reader.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (files.length >= MAX_FILES) return;
      if (e.name.startsWith('.') || e.name === 'node_modules') continue;
      const p = `${dir}/${e.name}`;
      if (e.isDirectory()) await walk(p);
      else if (SOURCE.test(e.name)) files.push(p);
    }
  };
  await walk(base);

  const missing = new Map<string, string>();
  for (const f of files) {
    let text: string;
    try {
      text = await reader.readFile(f, 'utf8');
    } catch {
      continue;
    }
    for (const name of importedPackages(text)) {
      if (declared[name] !== undefined || PROVIDED.has(name) || missing.has(name)) continue;
      missing.set(name, f.slice(base.length + 1));
    }
  }
  for (const [name, where] of missing) {
    problems.push(
      `${where} imports '${name}', which package.json does not declare — the preview will fail with "Cannot find module '${name}'". Add it with add_dependency.`,
    );
  }
  return problems;
}
