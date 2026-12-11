import type { CandidateWord } from '../types.js';

export interface ChatMessage {
  role: 'system' | 'user';
  content: string;
}

const SYSTEM_PROMPT = [
  'You are a technical-English tutor for Chinese-speaking software engineers.',
  'Given a word and the EXACT sentence it appears in, output ONLY valid JSON.',
  'Rules:',
  '- "meaning": concise Chinese focused on the sense in THIS context; if the technical',
  '  sense differs from the everyday meaning, state that nuance briefly.',
  '- "collocations": 3 to 5 high-frequency phrases from real technical usage.',
  '- "example": one natural sentence in a software / AI domain.',
  '- No markdown, no code fences, no extra keys.',
  'Output shape: {"word":"...","meaning":"...","collocations":["..."],"example":"..."}',
].join('\n');

export function buildEnrichPrompt(candidate: CandidateWord, author: string): ChatMessage[] {
  return [
    { role: 'system', content: SYSTEM_PROMPT },
    {
      role: 'user',
      content: JSON.stringify({
        word: candidate.lemma,
        surface: candidate.surface,
        sentence: candidate.sentence,
        author,
        hint: candidate.hint,
      }),
    },
  ];
}
