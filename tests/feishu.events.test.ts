import { createHash } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadConfig, type Config } from '../src/config.js';
import { initDb } from '../src/db/index.js';
import { getProfile as readProfile, userExists as hasUser } from '../src/db/repository.js';
import type { FeishuSender } from '../src/feishu/client.js';
import { handleFeishuEvent } from '../src/feishu/events.js';
import { createHandlers } from '../src/feishu/handlers.js';
import { setLogLevel } from '../src/util/logger.js';

function makeConfig(overrides: Partial<Config> = {}): Config {
  return {
    ...loadConfig(),
    FEISHU_MOCK: true,
    LOG_LEVEL: 'error',
    ...overrides,
  };
}

function fakeSender(): FeishuSender & {
  sendCard: ReturnType<typeof vi.fn>;
  sendText: ReturnType<typeof vi.fn>;
  uploadFile: ReturnType<typeof vi.fn>;
  sendFile: ReturnType<typeof vi.fn>;
} {
  return {
    sendCard: vi.fn(async () => 'om_test'),
    sendText: vi.fn(async () => 'om_test'),
    uploadFile: vi.fn(async () => 'file_test'),
    sendFile: vi.fn(async () => 'om_test'),
  };
}

function messageEvent(openId = 'ou_test', text = 'hello'): Buffer {
  return Buffer.from(
    JSON.stringify({
      schema: '2.0',
      header: { event_type: 'im.message.receive_v1', token: 't' },
      event: {
        sender: { sender_id: { open_id: openId } },
        message: { content: JSON.stringify({ text }) },
      },
    }),
  );
}

function cardEvent(openId: string, action: 'known' | 'ignore'): Buffer {
  return Buffer.from(
    JSON.stringify({
      schema: '2.0',
      header: { event_type: 'card.action.trigger', token: 't' },
      event: {
        action: { value: { a: action, w: 'leaky' } },
        operator: { open_id: openId },
      },
    }),
  );
}

beforeEach(() => {
  setLogLevel('error');
  initDb(join(mkdtempSync(join(tmpdir(), 'x-vocab-test-')), 'test.sqlite'));
});

describe('Feishu event loop', () => {
  it('echoes the challenge in mock mode', async () => {
    const raw = Buffer.from(
      JSON.stringify({ type: 'url_verification', challenge: 'abc-123', token: 't' }),
    );
    const result = await handleFeishuEvent(raw, {}, makeConfig(), createHandlers(fakeSender()));
    expect(result.status).toBe(200);
    expect(result.body).toEqual({ challenge: 'abc-123' });
  });

  it('rejects a bad signature when an encrypt key is configured', async () => {
    const raw = Buffer.from(JSON.stringify({ type: 'url_verification', challenge: 'abc' }));
    const config = makeConfig({ FEISHU_MOCK: false, FEISHU_ENCRYPT_KEY: 'secret' });
    const result = await handleFeishuEvent(raw, {}, config, createHandlers(fakeSender()));
    expect(result.status).toBe(403);
  });

  it('accepts a correctly signed request', async () => {
    const raw = JSON.stringify({ type: 'url_verification', challenge: 'abc' });
    const signature = createHash('sha256')
      .update(`123${'nonce'}secret${raw}`)
      .digest('hex');
    const headers = {
      'x-lark-request-timestamp': '123',
      'x-lark-request-nonce': 'nonce',
      'x-lark-signature': signature,
    };
    const config = makeConfig({ FEISHU_MOCK: false, FEISHU_ENCRYPT_KEY: 'secret' });
    const result = await handleFeishuEvent(
      Buffer.from(raw),
      headers,
      config,
      createHandlers(fakeSender()),
    );
    expect(result.status).toBe(200);
    expect(result.body).toEqual({ challenge: 'abc' });
  });

  it('registers a user on first DM and pushes the welcome + seed cards', async () => {
    const sender = fakeSender();
    await handleFeishuEvent(messageEvent(), {}, makeConfig(), createHandlers(sender));

    expect(hasUser('ou_test')).toBe(true);
    expect(sender.sendCard).toHaveBeenCalledTimes(2);
    expect(readProfile('ou_test').learning.has('leaky')).toBe(true);
  });

  it('does not push the seed card again on later messages', async () => {
    const sender = fakeSender();
    const handlers = createHandlers(sender);
    const config = makeConfig();

    await handleFeishuEvent(messageEvent('ou_test', 'first'), {}, config, handlers);
    await handleFeishuEvent(messageEvent('ou_test', 'second'), {}, config, handlers);

    expect(sender.sendCard).toHaveBeenCalledTimes(2);
  });

  it('moves a word to known_words on the 已掌握 button', async () => {
    const sender = fakeSender();
    const handlers = createHandlers(sender);
    const config = makeConfig();

    await handleFeishuEvent(messageEvent(), {}, config, handlers);
    const result = await handleFeishuEvent(cardEvent('ou_test', 'known'), {}, config, handlers);

    expect(result.body).toEqual({ toast: { type: 'success', content: '已掌握，已加入词库' } });
    const profile = readProfile('ou_test');
    expect(profile.known.has('leaky')).toBe(true);
    expect(profile.learning.has('leaky')).toBe(false);
  });

  it('moves a word to ignored_words on the 忽略 button', async () => {
    const sender = fakeSender();
    const handlers = createHandlers(sender);
    const config = makeConfig();

    await handleFeishuEvent(messageEvent(), {}, config, handlers);
    const result = await handleFeishuEvent(cardEvent('ou_test', 'ignore'), {}, config, handlers);

    expect(result.body).toEqual({ toast: { type: 'success', content: '已忽略，不再推送' } });
    expect(readProfile('ou_test').ignored.has('leaky')).toBe(true);
  });

  it('generates and sends an apkg on /export', async () => {
    const sender = fakeSender();
    const handlers = createHandlers(sender);
    const config = makeConfig();

    await handleFeishuEvent(messageEvent('ou_test', 'hello'), {}, config, handlers);
    sender.sendText.mockClear();

    await handleFeishuEvent(messageEvent('ou_test', '/export'), {}, config, handlers);

    expect(sender.sendText).toHaveBeenCalledWith('ou_test', '正在生成 Anki 卡牌包…');
    await vi.waitFor(() => expect(sender.uploadFile).toHaveBeenCalledTimes(1));
    expect(sender.sendFile).toHaveBeenCalledWith('ou_test', 'file_test');
  });
});
