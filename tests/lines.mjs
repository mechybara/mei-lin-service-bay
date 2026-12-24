// everything she can say, read from the source
import { readFile } from 'node:fs/promises';

export async function herLines() {
  const src = await readFile(new URL('../src/service/voice.ts', import.meta.url), 'utf8');
  return [...src.matchAll(/"((?:[^"\\]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'/g)].map((m) => (m[1] ?? m[2]).replace(/\\'/g, "'")).filter((s) => /\s/.test(s) && /[a-z]/.test(s));
}
