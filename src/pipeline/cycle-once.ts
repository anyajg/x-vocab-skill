import { loadConfig } from '../config.js';
import { initDb } from '../db/index.js';
import { createFeishuClient } from '../feishu/client.js';
import { setLogLevel } from '../util/logger.js';
import { runCycle } from './cycle.js';

const config = loadConfig();
setLogLevel(config.LOG_LEVEL);
initDb(config.DATABASE_PATH);

runCycle(config, createFeishuClient(config))
  .then((result) => {
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  })
  .catch((error: unknown) => {
    process.stderr.write(`${String(error)}\n`);
    process.exitCode = 1;
  });
