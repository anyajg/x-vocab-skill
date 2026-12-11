import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadConfig, type Config } from '../src/config.js';
import { initDb } from '../src/db/index.js';
import {
  getProfile,
  markIgnored,
  moveLearningToKnown,
  upsertUser,
} from '../src/db/repository.js';
import type { FeishuSender } from '../src/feishu/client.js';
import { runCycle } from '../src/pipeline/cycle.js';
import { setLogLevel } from '../src/util/logger.js';

const fixture = fileURLToPath(new URL('./fixtures/tweet.json', import.meta.url));

function makeConfig(): Config {
  return {
    ...loadConfig(),
    FX_MOCK_FILE: fixture,
    LLM_MOCK: true,
    LOG_LEVEL: 'error',
    WORDS_PER_TWEET: 2,
  };
}

function fakeSender(): FeishuSender & { sendCard: ReturnType<typeof vi.fn> } {
  return {
    sendCard: vi.fn(async () => 'om_test'),
    sendText: vi.fn(async () => 'om_test'),
    uploadFile: vi.fn(async () => 'file_test'),
    sendFile: vi.fn(async () => 'om_test'),
  };
}

function cardsFor(sender: ReturnType<typeof fakeSender>, openId: string): string[] {
  return sender.sendCard.mock.calls
    .filter((call) => call[0] === openId)
    .map((call) => JSON.stringify(call[1]));
}

beforeEach(() => {
  setLogLevel('error');
  initDb(join(mkdtempSync(join(tmpdir(), 'x-vocab-cycle-')), 'cycle.sqlite'));
});

describe('cycle fan-out', () => {
  it('pushes each enriched word to every registered user', async () => {
    upsertUser('ou_a');
    upsertUser('ou_b');
    const sender = fakeSender();

    const result = await runCycle(makeConfig(), sender);

    expect(result.pushed).toBe(10);
    expect(sender.sendCard).toHaveBeenCalledTimes(10);
    expect(getProfile('ou_a').learning.size).toBe(5);
    expect(getProfile('ou_b').learning.size).toBe(5);
  });

  it('never pushes a word the user already marked as known', async () => {
    upsertUser('ou_a');
    moveLearningToKnown('ou_a', 'leaky');
    const sender = fakeSender();

    await runCycle(makeConfig(), sender);

    expect(cardsFor(sender, 'ou_a').some((card) => card.includes('"w":"leaky"'))).toBe(false);
    expect(getProfile('ou_a').learning.has('leaky')).toBe(false);
    expect(getProfile('ou_a').known.has('leaky')).toBe(true);
  });

  it('never pushes a word the user ignored', async () => {
    upsertUser('ou_a');
    markIgnored('ou_a', 'mean');
    const sender = fakeSender();

    await runCycle(makeConfig(), sender);

    expect(cardsFor(sender, 'ou_a').some((card) => card.includes('"w":"mean"'))).toBe(false);
    expect(getProfile('ou_a').ignored.has('mean')).toBe(true);
  });

  it('does not re-push on a second run', async () => {
    upsertUser('ou_a');
    const sender = fakeSender();
    const config = makeConfig();

    const first = await runCycle(config, sender);
    const second = await runCycle(config, sender);

    expect(first.pushed).toBe(5);
    expect(second.newTweets).toBe(0);
    expect(second.pushed).toBe(0);
    expect(sender.sendCard).toHaveBeenCalledTimes(5);
  });
});
