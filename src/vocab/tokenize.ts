export interface Token {
  surface: string;
  sentence: string;
}

const STOPWORDS = new Set([
  'a', 'about', 'again', 'all', 'am', 'an', 'and', 'any', 'are', 'as', 'at', 'be', 'because',
  'been', 'both', 'but', 'by', 'can', 'could', 'did', 'different', 'do', 'does', 'done', 'down',
  'each', 'every', 'few', 'for', 'from', 'had', 'has', 'have', 'he', 'her', 'here', 'hers',
  'him', 'his', 'how', 'i', 'if', 'in', 'into', 'is', 'it', 'its', 'just', 'me', 'might', 'more',
  'most', 'must', 'my', 'no', 'not', 'of', 'off', 'on', 'once', 'only', 'or', 'other', 'our',
  'out', 'over', 'own', 'same', 'she', 'should', 'so', 'some', 'such', 'than', 'that', 'the',
  'their', 'them', 'then', 'there', 'these', 'they', 'this', 'those', 'though', 'to', 'too',
  'under', 'up', 'very', 'was', 'we', 'were', 'what', 'when', 'where', 'which', 'while', 'who',
  'why', 'will', 'with', 'would', 'you', 'your',
]);

function splitSentences(text: string): string[] {
  return text
    .split(/\n+|(?<=[.!?])\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

export function isStopword(word: string): boolean {
  return STOPWORDS.has(word.toLowerCase());
}

export function tokenize(text: string): Token[] {
  const tokens: Token[] = [];

  for (const sentence of splitSentences(text)) {
    const cleaned = sentence
      .replace(/https?:\/\/\S+/g, ' ')
      .replace(/@[\w]+/g, ' ')
      .replace(/#[^\s#]+/g, ' ')
      .replace(/[^\p{L}\p{N}'\- ]/gu, ' ');

    for (const raw of cleaned.split(/\s+/)) {
      const surface = raw.replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, '');
      if (surface.length < 3) continue;
      if (!/^[a-zA-Z][a-zA-Z'\-]*$/.test(surface)) continue;
      if (STOPWORDS.has(surface.toLowerCase())) continue;
      tokens.push({ surface, sentence });
    }
  }

  return tokens;
}
