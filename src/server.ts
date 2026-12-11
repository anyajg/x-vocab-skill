import express from 'express';
import type { Config } from './config.js';
import { createFeishuClient, type FeishuSender } from './feishu/client.js';
import { handleFeishuEvent } from './feishu/events.js';
import { createHandlers } from './feishu/handlers.js';
import { logger } from './util/logger.js';

export function createServer(config: Config, sender?: FeishuSender) {
  const app = express();
  const client = sender ?? createFeishuClient(config);
  const handlers = createHandlers(client);

  app.get('/healthz', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  app.post('/feishu/events', express.raw({ type: '*/*' }), async (req, res) => {
    const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
    try {
      const result = await handleFeishuEvent(raw, req.headers, config, handlers);
      res.status(result.status).json(result.body);
    } catch (error) {
      logger.error('Feishu event handling failed', error);
      res.status(500).json({ msg: 'internal error' });
    }
  });

  return app;
}
