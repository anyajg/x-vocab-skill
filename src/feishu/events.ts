import {
  createDecipheriv,
  createHash,
  timingSafeEqual,
} from 'node:crypto';
import type { Config } from '../config.js';
import { logger } from '../util/logger.js';

export interface EventResult {
  status: number;
  body: unknown;
}

export interface ActionHandlers {
  onMessage(openId: string, text: string): Promise<void>;
  onCardAction(
    openId: string,
    kind: 'known' | 'ignore',
    lemma: string,
  ): Promise<unknown>;
}

type Headers = Record<string, string | string[] | undefined>;

function headerValue(headers: Headers, name: string): string {
  const value = headers[name];
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** Signatures are computed over the untouched request bytes, not a re-serialized object. */
export function verifySignature(raw: string, headers: Headers, encryptKey: string): boolean {
  const timestamp = headerValue(headers, 'x-lark-request-timestamp');
  const nonce = headerValue(headers, 'x-lark-request-nonce');
  const signature = headerValue(headers, 'x-lark-signature');
  if (!timestamp || !nonce || !signature || !encryptKey) return false;

  const expected = createHash('sha256')
    .update(timestamp + nonce + encryptKey + raw)
    .digest('hex');
  return safeEqual(expected, signature);
}

export function decryptPayload(encrypted: string, encryptKey: string): unknown {
  const key = createHash('sha256').update(encryptKey).digest();
  const buffer = Buffer.from(encrypted, 'base64');
  const iv = buffer.subarray(0, 16);
  const ciphertext = buffer.subarray(16);
  const decipher = createDecipheriv('aes-256-cbc', key, iv);
  const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return JSON.parse(plain.toString('utf8')) as unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function asRecord(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

export function parseCardAction(data: unknown): {
  openId: string;
  kind: 'known' | 'ignore';
  lemma: string;
} | null {
  const event = asRecord(asRecord(data).event);
  const value = asRecord(event.action).value;
  const openId = asRecord(event.operator).open_id;

  if (!isRecord(value) || typeof openId !== 'string') return null;
  const { a, w } = value;
  if ((a !== 'known' && a !== 'ignore') || typeof w !== 'string') return null;
  return { openId, kind: a, lemma: w };
}

export function parseMessageEvent(data: unknown): { openId: string; text: string } | null {
  const event = asRecord(asRecord(data).event);
  const openId = asRecord(asRecord(event.sender).sender_id).open_id;
  if (typeof openId !== 'string') return null;

  const rawContent = event.message;
  const content = isRecord(rawContent) ? rawContent.content : undefined;
  let text = '';
  if (typeof content === 'string') {
    try {
      const parsed = JSON.parse(content) as { text?: unknown };
      text = typeof parsed.text === 'string' ? parsed.text : '';
    } catch {
      text = content;
    }
  }
  return { openId, text };
}

export async function handleFeishuEvent(
  raw: Buffer,
  headers: Headers,
  config: Config,
  handlers: ActionHandlers,
): Promise<EventResult> {
  const rawString = raw.toString('utf8');

  let body: unknown;
  try {
    body = JSON.parse(rawString) as unknown;
  } catch {
    return { status: 400, body: { msg: 'invalid json' } };
  }

  if (!config.FEISHU_MOCK) {
    if (config.FEISHU_ENCRYPT_KEY) {
      if (!verifySignature(rawString, headers, config.FEISHU_ENCRYPT_KEY)) {
        logger.warn('Feishu signature verification failed');
        return { status: 403, body: { msg: 'signature verification failed' } };
      }
    } else if (config.FEISHU_VERIFICATION_TOKEN) {
      const source = asRecord(body);
      const token = asRecord(source.header).token ?? source.token;
      if (token !== config.FEISHU_VERIFICATION_TOKEN) {
        logger.warn('Feishu verification token mismatch');
        return { status: 403, body: { msg: 'verification token mismatch' } };
      }
    }
  }

  let data = body;
  if (isRecord(body) && typeof body.encrypt === 'string') {
    if (!config.FEISHU_ENCRYPT_KEY) {
      return { status: 400, body: { msg: 'encrypted payload without encrypt key' } };
    }
    try {
      data = decryptPayload(body.encrypt, config.FEISHU_ENCRYPT_KEY);
    } catch (error) {
      logger.error('Failed to decrypt Feishu payload', error);
      return { status: 400, body: { msg: 'decrypt failed' } };
    }
  }

  const source = asRecord(data);
  const eventType = asRecord(source.header).event_type ?? source.type;

  if (eventType === 'url_verification') {
    return {
      status: 200,
      body: { challenge: source.challenge },
    };
  }

  if (typeof eventType === 'string' && eventType.startsWith('card.action')) {
    const action = parseCardAction(data);
    if (!action) {
      logger.warn('Unrecognized card action payload');
      return { status: 200, body: {} };
    }
    const result = await handlers.onCardAction(action.openId, action.kind, action.lemma);
    return { status: 200, body: result };
  }

  if (eventType === 'im.message.receive_v1') {
    const message = parseMessageEvent(data);
    if (!message) {
      logger.warn('Unrecognized message event payload');
      return { status: 200, body: {} };
    }
    await handlers.onMessage(message.openId, message.text);
    return { status: 200, body: {} };
  }

  logger.debug('Unhandled Feishu event', eventType);
  return { status: 200, body: {} };
}
