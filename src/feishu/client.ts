import * as lark from '@larksuiteoapi/node-sdk';
import type { Config } from '../config.js';
import { logger } from '../util/logger.js';

export interface CardSender {
  sendCard(openId: string, card: Record<string, unknown>): Promise<string>;
  sendText(openId: string, text: string): Promise<string>;
}

export interface FileSender {
  uploadFile(file: Buffer, fileName: string): Promise<string>;
  sendFile(openId: string, fileKey: string): Promise<string>;
}

export type FeishuSender = CardSender & FileSender;

export class FeishuClient implements FeishuSender {
  private readonly client: lark.Client | null;
  private readonly mock: boolean;

  constructor(config: Config) {
    this.mock = config.FEISHU_MOCK;
    if (!this.mock) {
      if (!config.FEISHU_APP_ID || !config.FEISHU_APP_SECRET) {
        throw new Error('FEISHU_APP_ID and FEISHU_APP_SECRET are required unless FEISHU_MOCK=true');
      }
      this.client = new lark.Client({
        appId: config.FEISHU_APP_ID,
        appSecret: config.FEISHU_APP_SECRET,
      });
    } else {
      this.client = null;
      logger.warn('Feishu mock mode: cards will be logged, not sent');
    }
  }

  async sendCard(openId: string, card: Record<string, unknown>): Promise<string> {
    if (!this.client) {
      logger.info('[mock] sendCard', openId, JSON.stringify(card));
      return `om_mock_${Date.now()}`;
    }

    const response = await this.client.im.v1.message.create({
      params: { receive_id_type: 'open_id' },
      data: {
        receive_id: openId,
        msg_type: 'interactive',
        content: JSON.stringify(card),
      },
    });

    if (response.code !== 0) {
      throw new Error(`Feishu sendCard failed: ${response.code} ${response.msg ?? ''}`);
    }
    return response.data?.message_id ?? '';
  }

  async sendText(openId: string, text: string): Promise<string> {
    if (!this.client) {
      logger.info('[mock] sendText', openId, text);
      return `om_mock_${Date.now()}`;
    }

    const response = await this.client.im.v1.message.create({
      params: { receive_id_type: 'open_id' },
      data: {
        receive_id: openId,
        msg_type: 'text',
        content: JSON.stringify({ text }),
      },
    });

    if (response.code !== 0) {
      throw new Error(`Feishu sendText failed: ${response.code} ${response.msg ?? ''}`);
    }
    return response.data?.message_id ?? '';
  }

  async uploadFile(file: Buffer, fileName: string): Promise<string> {
    if (!this.client) {
      logger.info('[mock] uploadFile', fileName, file.length, 'bytes');
      return `file_mock_${Date.now()}`;
    }

    const response = await this.client.im.file.create({
      data: { file_type: 'stream', file_name: fileName, file },
    });

    if (!response?.file_key) {
      throw new Error('Feishu uploadFile did not return a file_key');
    }
    return response.file_key;
  }

  async sendFile(openId: string, fileKey: string): Promise<string> {
    if (!this.client) {
      logger.info('[mock] sendFile', openId, fileKey);
      return `om_mock_${Date.now()}`;
    }

    const response = await this.client.im.v1.message.create({
      params: { receive_id_type: 'open_id' },
      data: {
        receive_id: openId,
        msg_type: 'file',
        content: JSON.stringify({ file_key: fileKey }),
      },
    });

    if (response.code !== 0) {
      throw new Error(`Feishu sendFile failed: ${response.code} ${response.msg ?? ''}`);
    }
    return response.data?.message_id ?? '';
  }
}

export function createFeishuClient(config: Config): FeishuClient {
  return new FeishuClient(config);
}
