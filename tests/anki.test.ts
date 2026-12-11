import Database from 'better-sqlite3';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { buildApkg, noteIdFor } from '../src/anki/export.js';

describe('Anki export', () => {
  it('builds a valid apkg with the custom four fields', async () => {
    const bytes = await buildApkg(
      [
        {
          word: 'leaky',
          meaning: '抽象泄漏 <b>x</b>',
          collocations: ['leaky abstraction'],
          example: 'Every abstraction is leaky.',
        },
      ],
      'ou_test',
    );

    expect(bytes.subarray(0, 4).toString('hex')).toBe('504b0304');

    const zip = await JSZip.loadAsync(bytes);
    const collection = zip.file('collection.anki2');
    expect(collection).not.toBeNull();

    const dbPath = join(mkdtempSync(join(tmpdir(), 'anki-test-')), 'collection.anki2');
    writeFileSync(dbPath, await collection!.async('nodebuffer'));
    const db = new Database(dbPath, { readonly: true });
    const rows = db.prepare('SELECT flds FROM notes').all() as { flds: string }[];
    db.close();

    expect(rows).toHaveLength(1);
    const fields = rows[0]!.flds.split('\x1f');
    expect(fields[0]).toBe('leaky');
    expect(fields[1]).toContain('&lt;b&gt;');
    expect(fields[2]).toContain('leaky abstraction');
    expect(fields[3]).toContain('Every abstraction is leaky.');
  });

  it('derives stable, owner-scoped note ids', () => {
    expect(noteIdFor('ou_test', 'leaky')).toBe(noteIdFor('ou_test', 'leaky'));
    expect(noteIdFor('ou_test', 'leaky')).not.toBe(noteIdFor('ou_other', 'leaky'));
  });
});
