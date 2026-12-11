import AnkiExport from 'anki-apkg-export';
import { createHash } from 'node:crypto';
import { getExportWords } from '../db/repository.js';
import type { ExportWord } from '../types.js';
import { escapeHtml } from '../util/html.js';
import { DECK_NAME, MODEL_ID, VOCAB_MODEL } from './model.js';

export function noteIdFor(ownerId: string, lemma: string): string {
  const hash = createHash('sha1').update(`${ownerId}:${lemma}`).digest('hex').slice(0, 16);
  return `xvocab:${hash}`;
}

export async function buildApkg(words: ExportWord[], ownerId: string): Promise<Buffer> {
  const deck = await AnkiExport.create(DECK_NAME, {
    model: VOCAB_MODEL,
    modelId: MODEL_ID,
  });

  try {
    for (const word of words) {
      deck.addNote(
        {
          word: escapeHtml(word.word),
          meaning: escapeHtml(word.meaning),
          collocations: escapeHtml(word.collocations.join(' · ')),
          example: escapeHtml(word.example),
        },
        {
          noteId: noteIdFor(ownerId, word.word.toLowerCase()),
          tags: ['x-vocab-skill'],
        },
      );
    }
    return Buffer.from(await deck.save({ type: 'uint8array' }));
  } finally {
    deck.close();
  }
}

export async function exportVocabToBuffer(ownerId: string): Promise<Buffer> {
  return buildApkg(getExportWords(ownerId), ownerId);
}
