import { exportVocabToBuffer } from '../anki/export.js';
import {
  getExportWords,
  getProfile,
  markIgnored,
  markPushed,
  moveLearningToKnown,
  upsertUser,
  userExists,
} from '../db/repository.js';
import type { EnrichedWord } from '../types.js';
import { logger } from '../util/logger.js';
import type { FeishuSender } from './client.js';
import { buildVocabCard, buildWelcomeCard } from './cards.js';
import type { ActionHandlers } from './events.js';

const SEED_WORD: EnrichedWord = {
  lemma: 'leaky',
  surface: 'leaky',
  meaning:
    '抽象泄漏：抽象未能屏蔽其内部实现细节，导致使用者不得不依赖这些细节。日常义为"漏水的"。',
  collocations: ['leaky abstraction', 'leaky bucket', 'memory leak'],
  example: 'Every abstraction is leaky to some degree.',
};

const MAX_FILE_BYTES = 30 * 1024 * 1024;

export async function exportVocabFile(openId: string, sender: FeishuSender): Promise<void> {
  if (getExportWords(openId).length === 0) {
    await sender.sendText(openId, '还没有可导出的单词，先等我推送几张卡片吧');
    return;
  }

  const file = await exportVocabToBuffer(openId);
  if (file.length > MAX_FILE_BYTES) {
    logger.warn('apkg exceeds Feishu 30MB limit for', openId, file.length);
    await sender.sendText(openId, '卡牌包过大，暂时无法通过飞书发送');
    return;
  }

  const fileKey = await sender.uploadFile(file, 'x-vocab-skill.apkg');
  await sender.sendFile(openId, fileKey);
  logger.info('Exported apkg for', openId, file.length, 'bytes');
}

export function createHandlers(sender: FeishuSender): ActionHandlers {
  return {
    async onMessage(openId: string, text: string): Promise<void> {
      if (!userExists(openId)) {
        upsertUser(openId);
        await sender.sendCard(openId, buildWelcomeCard());

        const profile = getProfile(openId);
        if (
          !profile.known.has(SEED_WORD.lemma) &&
          !profile.learning.has(SEED_WORD.lemma) &&
          !profile.ignored.has(SEED_WORD.lemma)
        ) {
          markPushed(openId, SEED_WORD);
          await sender.sendCard(openId, buildVocabCard(SEED_WORD));
        }

        logger.info('Registered new Feishu user', openId);
        return;
      }

      if (text.trim() === '/export') {
        await sender.sendText(openId, '正在生成 Anki 卡牌包…');
        void exportVocabFile(openId, sender).catch(async (error: unknown) => {
          logger.error('Failed to export vocab for', openId, error);
          try {
            await sender.sendText(openId, '导出失败，请稍后重试');
          } catch (sendError) {
            logger.error('Failed to send export error message', sendError);
          }
        });
      }
    },

    async onCardAction(
      openId: string,
      kind: 'known' | 'ignore',
      lemma: string,
    ): Promise<unknown> {
      if (kind === 'known') {
        moveLearningToKnown(openId, lemma);
        return { toast: { type: 'success', content: '已掌握，已加入词库' } };
      }

      markIgnored(openId, lemma);
      return { toast: { type: 'success', content: '已忽略，不再推送' } };
    },
  };
}
