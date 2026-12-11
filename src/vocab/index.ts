import type { CandidateWord } from '../types.js';
import { getCefrSet } from './cefr.js';
import { lemmatize } from './lemmatize.js';
import { getSemiTechnicalMap } from './semiTechnical.js';
import { tokenize } from './tokenize.js';

export function extractCandidates(text: string, limit: number): CandidateWord[] {
  const cefr = getCefrSet();
  const semiTechnical = getSemiTechnicalMap();
  const lowerText = text.toLowerCase();
  const best = new Map<string, CandidateWord>();

  for (const token of tokenize(text)) {
    const lemma = lemmatize(token.surface.toLowerCase());
    const hint = semiTechnical.get(lemma);
    let score = 0;

    if (hint) score += 2;
    if (cefr.has(lemma)) score += 1;
    if (hint && hint.collocations.some((phrase) => lowerText.includes(phrase.toLowerCase()))) {
      score += 2;
    }
    if (score === 0) continue;

    const previous = best.get(lemma);
    if (!previous || score > previous.score) {
      best.set(lemma, {
        lemma,
        surface: token.surface,
        sentence: token.sentence,
        score,
        hint,
      });
    }
  }

  return [...best.values()]
    .sort((a, b) => b.score - a.score || a.lemma.localeCompare(b.lemma))
    .slice(0, limit);
}

export { tokenize } from './tokenize.js';
export { lemmatize } from './lemmatize.js';
