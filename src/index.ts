import { loadConfig } from './config.js';
import { initDb } from './db/index.js';
import { createFeishuClient } from './feishu/client.js';
import { startScheduler } from './scheduler/index.js';
import { createServer } from './server.js';
import { logger, setLogLevel } from './util/logger.js';

const config = loadConfig();
setLogLevel(config.LOG_LEVEL);

initDb(config.DATABASE_PATH);
logger.info('Database initialized at', config.DATABASE_PATH);

const client = createFeishuClient(config);
const app = createServer(config, client);
const server = app.listen(config.PORT, () => {
  logger.info(`HTTP server listening on port ${config.PORT}`);
});

startScheduler(config, client);

function shutdown(): void {
  server.close(() => {
    logger.info('Shutdown complete');
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
