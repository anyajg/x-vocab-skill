import { readFileSync } from 'node:fs';

let cache: Set<string> | null = null;

export function getCefrSet(): Set<string> {
  if (!cache) {
    const raw = readFileSync(new URL('./data/cefr.json', import.meta.url), 'utf8');
    cache = new Set((JSON.parse(raw) as string[]).map((word) => word.toLowerCase()));
  }
  return cache;
}
