import { readFileSync } from 'node:fs';
import type { SenseHint } from '../types.js';

let cache: Map<string, SenseHint> | null = null;

export function getSemiTechnicalMap(): Map<string, SenseHint> {
  if (!cache) {
    const raw = readFileSync(new URL('./data/semiTechnical.json', import.meta.url), 'utf8');
    const parsed = JSON.parse(raw) as Record<string, SenseHint>;
    cache = new Map(
      Object.entries(parsed).map(([lemma, hint]) => [lemma.toLowerCase(), hint]),
    );
  }
  return cache;
}
