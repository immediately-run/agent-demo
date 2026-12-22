import { describe, expect, it } from 'vitest';
import { checkImports, importedPackages, isUnresolvableVersion, packageOf, type ImportReader } from './importCheck';

/** A tiny in-memory tree: path → contents; directories are implied by the paths. */
function memFs(files: Record<string, string>): ImportReader {
  return {
    async readFile(p: string) {
      if (!(p in files)) throw Object.assign(new Error(`ENOENT ${p}`), { code: 'ENOENT' });
      return files[p];
    },
    async readdir(dir: string) {
      const names = new Map<string, boolean>();
      for (const p of Object.keys(files)) {
        if (!p.startsWith(`${dir}/`)) continue;
        const rest = p.slice(dir.length + 1);
        const [head, ...tail] = rest.split('/');
        names.set(head, tail.length > 0 || names.get(head) === true);
      }
      return [...names].map(([name, isDir]) => ({ name, isDirectory: () => isDir }));
    },
  };
}

const ROOT = '/app';

describe('packageOf / importedPackages', () => {
  it('names the package of a bare specifier and ignores relative, absolute and URL ones', () => {
    expect(packageOf('lucide-react')).toBe('lucide-react');
    expect(packageOf('@immediately-run/sdk/sub')).toBe('@immediately-run/sdk');
    expect(packageOf('lodash/debounce')).toBe('lodash');
    expect(packageOf('./App')).toBeNull();
    expect(packageOf('/abs')).toBeNull();
    expect(packageOf('node:fs')).toBeNull();
  });

  it('finds static, side-effect, re-export and dynamic imports', () => {
    const text = [
      "import { Globe } from 'lucide-react';",
      "import './index.css';",
      'import "zustand";',
      "export { x } from '@scope/pkg/deep';",
      "const m = await import('date-fns');",
    ].join('\n');
    expect(importedPackages(text).sort()).toEqual(['@scope/pkg', 'date-fns', 'lucide-react', 'zustand']);
  });

  it('treats a dist-tag and * as unresolvable, a range or x-range as fine', () => {
    for (const v of ['latest', 'next', '*', '']) expect(isUnresolvableVersion(v)).toBe(true);
    for (const v of ['^1.2.3', '1.2.3', '~0.4', '>=2', 'x', '1.x']) expect(isUnresolvableVersion(v)).toBe(false);
  });
});

describe('checkImports', () => {
  // The field test's exact shape: lucide-react declared as "latest".
  it('flags a dependency declared as a dist-tag', async () => {
    const fs = memFs({
      [`${ROOT}/package.json`]: JSON.stringify({ dependencies: { 'lucide-react': 'latest', '@immediately-run/sdk': '^0.99.1' } }),
      [`${ROOT}/src/App.tsx`]: "import { Globe } from 'lucide-react';\nimport { chat } from '@immediately-run/sdk';",
    });
    const out = await checkImports(ROOT, fs);
    expect(out).toHaveLength(1);
    expect(out[0]).toContain('lucide-react@"latest"');
  });

  it('flags an import of an undeclared package, naming the file', async () => {
    const fs = memFs({
      [`${ROOT}/package.json`]: JSON.stringify({ dependencies: {} }),
      [`${ROOT}/src/components/Icon.tsx`]: "import { Globe } from 'lucide-react';",
    });
    const out = await checkImports(ROOT, fs);
    expect(out).toEqual([expect.stringContaining("src/components/Icon.tsx imports 'lucide-react'")]);
  });

  it('accepts declared packages, runtime-provided react, and skips node_modules and dot-dirs', async () => {
    const fs = memFs({
      [`${ROOT}/package.json`]: JSON.stringify({ dependencies: { zustand: '^4.5.0' }, devDependencies: { vitest: '^4' } }),
      [`${ROOT}/src/App.tsx`]:
        "import React from 'react';\nimport { createRoot } from 'react-dom/client';\nimport { create } from 'zustand';\nimport './x';",
      [`${ROOT}/src/App.test.ts`]: "import { it } from 'vitest';",
      [`${ROOT}/node_modules/foo/index.js`]: "import 'undeclared-a';",
      [`${ROOT}/.cache/x.js`]: "import 'undeclared-b';",
    });
    expect(await checkImports(ROOT, fs)).toEqual([]);
  });

  it('returns nothing when there is no package.json to check against', async () => {
    expect(await checkImports(ROOT, memFs({ [`${ROOT}/src/App.tsx`]: "import 'x';" }))).toEqual([]);
  });
});
