import { describe, expect, it } from 'vitest';
import { parseEnrichment } from '../src/llm/parse.js';

const valid = {
  word: 'leaky',
  meaning: '抽象泄漏：抽象未屏蔽内部细节',
  collocations: ['leaky abstraction'],
  example: 'Every abstraction is leaky.',
};

describe('LLM output parsing', () => {
  it('parses plain JSON', () => {
    expect(parseEnrichment(JSON.stringify(valid))).toEqual(valid);
  });

  it('parses a markdown-fenced JSON block', () => {
    expect(parseEnrichment(`Here you go:\n\`\`\`json\n${JSON.stringify(valid)}\n\`\`\``)).toEqual(valid);
  });

  it('rejects invalid JSON', () => {
    expect(() => parseEnrichment('not json')).toThrow();
  });

  it('rejects output missing required fields', () => {
    expect(() => parseEnrichment(JSON.stringify({ word: 'leaky' }))).toThrow();
  });
});
