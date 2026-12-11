import type { EnrichedWord } from '../types.js';

export type Card = Record<string, unknown>;

export function buildWelcomeCard(): Card {
  return {
    schema: '2.0',
    header: {
      title: { tag: 'plain_text', content: 'X 技术英语学习' },
      template: 'blue',
    },
    body: {
      elements: [
        {
          tag: 'div',
          text: {
            tag: 'lark_md',
            content:
              '我会定时抓取技术大 V 的推文，挑出**半技术词**（通用词频高、但在技术语境下语义偏移的词），并生成语境释义、高频搭配和领域例句。\n\n' +
              '• 卡片上的**已掌握**：以后不再推送该词\n' +
              '• **忽略**：同样不再推送\n' +
              '• 发送 **/export**：导出 Anki 卡牌包（.apkg）',
          },
        },
      ],
    },
  };
}

export function buildVocabCard(word: EnrichedWord, sourceUrl?: string): Card {
  const source = sourceUrl ? `\n\n[来源推文](${sourceUrl})` : '';
  return {
    schema: '2.0',
    header: {
      title: { tag: 'plain_text', content: `今日半技术词：${word.surface}` },
      template: 'turquoise',
    },
    body: {
      elements: [
        {
          tag: 'div',
          text: {
            tag: 'lark_md',
            content:
              `**${word.surface}** — ${word.meaning}\n\n` +
              `**高频搭配**：${word.collocations.join(' / ')}\n\n` +
              `**领域例句**：${word.example}${source}`,
          },
        },
        {
          tag: 'action',
          actions: [
            {
              tag: 'button',
              text: { tag: 'plain_text', content: '已掌握' },
              type: 'primary',
              behaviors: [{ type: 'callback', value: { a: 'known', w: word.lemma } }],
            },
            {
              tag: 'button',
              text: { tag: 'plain_text', content: '忽略' },
              behaviors: [{ type: 'callback', value: { a: 'ignore', w: word.lemma } }],
            },
          ],
        },
      ],
    },
  };
}
