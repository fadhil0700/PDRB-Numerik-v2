import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

function walkTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkTsFiles(full));
    else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) out.push(full);
  }
  return out;
}

describe('architecture.boundaries — isolasi src/core/', () => {
  it('src/core/ tidak boleh mengimpor react, dexie, window, document, localStorage', () => {
    const coreDir = path.resolve(process.cwd(), 'src/core');
    const files = walkTsFiles(coreDir);
    expect(files.length).toBeGreaterThan(5);

    const forbiddenImports = [/from\s+['"]react/, /from\s+['"]dexie/, /from\s+['"]\.\.\/.*(db|store|features|components)/];
    const forbiddenGlobals = [/\bwindow\./, /\bdocument\./, /\blocalStorage\b/];

    for (const f of files) {
      const text = fs.readFileSync(f, 'utf-8');
      for (const re of forbiddenImports) {
        expect(re.test(text), `Forbidden import ${re} in ${f}`).toBe(false);
      }
      for (const re of forbiddenGlobals) {
        expect(re.test(text), `Forbidden global ${re} in ${f}`).toBe(false);
      }
    }
  });
});
