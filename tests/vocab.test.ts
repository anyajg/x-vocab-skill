import { describe, expect, it } from 'vitest';
import { extractCandidates, lemmatize, tokenize } from '../src/vocab/index.js';

describe('vocab filtering', () => {
  it('lemmatizes inflections', () => {
    expect(lemmatize('went')).toBe('go');
    expect(lemmatize('abstractions')).toBe('abstraction');
    expect(lemmatize('leaky')).toBe('leaky');
  });

  it('strips URLs, mentions, hashtags and stopwords', () => {
    const tokens = tokenize('Check https://x.com/a @someone #AI. The leaky abstraction!');
    const surfaces = tokens.map((token) => token.surface.toLowerCase());
    expect(surfaces).toContain('leaky');
    expect(surfaces).not.toContain('the');
    expect(surfaces).not.toContain('https');
    expect(surfaces).not.toContain('ai');
  });

  it('ranks leaky first in the leaky-abstraction sentence', () => {
    const candidates = extractCandidates(
      'Every abstraction is leaky to some degree. The leaky abstraction problem shows up in every layer.',
      2,
    );
    expect(candidates[0]?.lemma).toBe('leaky');
    expect(candidates[0]?.hint?.collocations).toContain('leaky abstraction');
  });

  it('respects the limit and never repeats a lemma', () => {
    const candidates = extractCandidates('mean pooling, mean value, token embedding, attention head', 2);
    expect(candidates).toHaveLength(2);
    expect(new Set(candidates.map((candidate) => candidate.lemma)).size).toBe(2);
  });
});
