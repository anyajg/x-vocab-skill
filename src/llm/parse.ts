import { z } from 'zod';

export const EnrichmentSchema = z.object({
  word: z.string().min(1),
  meaning: z.string().min(1),
  collocations: z.array(z.string()).min(1),
  example: z.string().min(1),
});

export type Enrichment = z.infer<typeof EnrichmentSchema>;

export function parseEnrichment(raw: string): Enrichment {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  const jsonText = start >= 0 && end > start ? raw.slice(start, end + 1) : raw;

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText) as unknown;
  } catch {
    throw new Error('LLM output is not valid JSON');
  }

  return EnrichmentSchema.parse(parsed);
}
