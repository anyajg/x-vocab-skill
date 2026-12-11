import type { Config } from '../config.js';
import { logger } from '../util/logger.js';
import type { ChatMessage } from './prompt.js';

interface CompletionResponse {
  choices?: { message?: { content?: string } }[];
}

function mockCompletion(messages: ChatMessage[]): string {
  const last = messages[messages.length - 1]?.content ?? '{}';
  let word = 'word';
  try {
    const parsed = JSON.parse(last) as { word?: unknown };
    if (typeof parsed.word === 'string') word = parsed.word;
  } catch {
    logger.warn('Could not parse mock prompt payload');
  }
  return JSON.stringify({
    word,
    meaning: `（mock）${word} 在当前技术语境下的含义`,
    collocations: [`${word} layer`, `${word} model`, `${word} pipeline`],
    example: `A mock example demonstrating ${word} in a real system.`,
  });
}

export async function chatCompletion(messages: ChatMessage[], config: Config): Promise<string> {
  if (config.LLM_MOCK) {
    return mockCompletion(messages);
  }
  if (!config.LLM_API_KEY) {
    throw new Error('LLM_API_KEY is required unless LLM_MOCK=true');
  }

  const endpoint = `${config.LLM_BASE_URL.replace(/\/$/, '')}/chat/completions`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.LLM_API_KEY}`,
    },
    body: JSON.stringify({
      model: config.LLM_MODEL,
      messages,
      temperature: 0.3,
      response_format: { type: 'json_object' },
    }),
    signal: AbortSignal.timeout(config.LLM_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`LLM request failed: ${response.status} ${await response.text()}`);
  }

  const payload = (await response.json()) as CompletionResponse;
  const content = payload.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('LLM response contained no message content');
  }
  return content;
}
