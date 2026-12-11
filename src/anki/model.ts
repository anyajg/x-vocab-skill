import type { ModelDefinition } from 'anki-apkg-export';

export const DECK_NAME = 'X Vocab Skill';

export const VOCAB_MODEL: ModelDefinition = {
  name: 'X Vocab Skill — Semi-technical Word',
  fields: ['word', 'meaning', 'collocations', 'example'],
  sortField: 'word',
  css: [
    '.card { font-family: "PingFang SC", "Microsoft YaHei", sans-serif;',
    '  font-size: 18px; text-align: left; color: #1f2937; background: #fff; }',
    '.word { font-size: 28px; font-weight: 700; color: #0f766e; margin-bottom: 12px; }',
    '.meaning { font-size: 19px; line-height: 1.6; margin-bottom: 14px; }',
    '.collocations { color: #4b5563; margin-bottom: 10px; }',
    '.example { color: #6b7280; font-style: italic; line-height: 1.5; }',
    'hr#answer { border: none; border-top: 1px solid #e5e7eb; margin: 16px 0; }',
    '.tags { display: none; }',
  ].join('\n'),
  templates: [
    {
      name: 'Vocab',
      questionFormat: '<div class="word">{{word}}</div>',
      answerFormat: [
        '<div class="word">{{word}}</div>',
        '<hr id="answer">',
        '<div class="meaning">{{meaning}}</div>',
        '<div class="collocations">{{collocations}}</div>',
        '<div class="example">{{example}}</div>',
      ].join(''),
      requiredFields: ['word'],
    },
  ],
};

export const MODEL_ID = 2026010101;
