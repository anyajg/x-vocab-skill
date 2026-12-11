export interface Tweet {
  id: string;
  text: string;
  createdTimestamp: number;
  author: string;
  url: string;
}

export interface SenseHint {
  senses: string[];
  collocations: string[];
  note?: string;
}

export interface CandidateWord {
  lemma: string;
  surface: string;
  sentence: string;
  score: number;
  hint?: SenseHint;
}

export interface EnrichedWord {
  lemma: string;
  surface: string;
  meaning: string;
  collocations: string[];
  example: string;
  sourceTweetId?: string;
  sourceUrl?: string;
}

export interface VocabProfile {
  known: Set<string>;
  learning: Set<string>;
  ignored: Set<string>;
}

export interface FeishuUser {
  openId: string;
  createdAt: number;
  locale: string;
}

export interface ExportWord {
  word: string;
  meaning: string;
  collocations: string[];
  example: string;
}
