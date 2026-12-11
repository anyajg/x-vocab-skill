import cron, { type ScheduledTask } from 'node-cron';
import type { Config } from '../config.js';
import type { CardSender } from '../feishu/client.js';
import { runCycle } from '../pipeline/cycle.js';
import { logger } from '../util/logger.js';

export function startScheduler(config: Config, sender: CardSender): ScheduledTask {
  let running = false;

  const task = cron.schedule(config.FETCH_CRON, async () => {
    if (running) {
      logger.warn('Previous cycle is still running; skipping this tick');
      return;
    }
    running = true;
    try {
      await runCycle(config, sender);
    } catch (error) {
      logger.error('Scheduled cycle failed', error);
    } finally {
      running = false;
    }
  });

  logger.info('Cron scheduled:', config.FETCH_CRON);
  return task;
}
