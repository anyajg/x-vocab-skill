import type { Config } from '../config.js';
import type { CandidateWord, EnrichedWord } from '../types.js';
import { logger } from '../util/logger.js';
import { chatCompletion } from './client.js';
import { parseEnrichment } from './parse.js';
import { buildEnrichPrompt, type ChatMessage } from './prompt.js';

export async function enrichCandidate(
  candidate: CandidateWord,
  author: string,
  config: Config,
): Promise<EnrichedWord | null> {
  const messages: ChatMessage[] = buildEnrichPrompt(candidate, author);

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const retryMessages =
        attempt === 0
          ? messages
          : [...messages, { role: 'user' as const, content: 'Return strict JSON only, no markdown fences.' }];
      const raw = await chatCompletion(retryMessages, config);
      const parsed = parseEnrichment(raw);
      return {
        lemma: candidate.lemma,
        surface: candidate.surface,
        meaning: parsed.meaning,
        collocations: parsed.collocations,
        example: parsed.example,
      };
    } catch (error) {
      logger.warn('LLM enrichment failed for', candidate.lemma, `attempt ${attempt + 1}`, error);
    }
  }

  return null;
}
