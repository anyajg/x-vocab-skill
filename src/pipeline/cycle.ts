import type { Config } from '../config.js';
import {
  getAllUsers,
  getMaxCreatedTs,
  getProfile,
  getState,
  insertProcessedTweet,
  markPushed,
  seenTweet,
  setState,
} from '../db/repository.js';
import type { CardSender } from '../feishu/client.js';
import { buildVocabCard } from '../feishu/cards.js';
import { enrichCandidate } from '../llm/enrich.js';
import { fetchTweets } from '../tweets/fetcher.js';
import type { CandidateWord, EnrichedWord } from '../types.js';
import { logger } from '../util/logger.js';
import { extractCandidates } from '../vocab/index.js';

export interface CycleResult {
  watermark: number;
  fetched: number;
  newTweets: number;
  candidates: number;
  enriched: number;
  pushed: number;
  words: EnrichedWord[];
}

export async function runCycle(config: Config, sender: CardSender): Promise<CycleResult> {
  const stored = getState('poll_watermark');
  const watermark = stored ? Number(stored) || 0 : 0;
  logger.info('Starting cycle with watermark', watermark);

  const tweets = await fetchTweets(watermark, config);
  const fresh = tweets.filter((tweet) => !seenTweet(tweet.id));
  logger.info('Fetched', tweets.length, 'tweets;', fresh.length, 'new');

  const candidates: CandidateWord[] = [];
  const uniqueWords = new Map<string, EnrichedWord>();

  for (const tweet of fresh) {
    const picked = extractCandidates(tweet.text, config.WORDS_PER_TWEET);
    candidates.push(...picked);

    const enriched: EnrichedWord[] = [];
    for (const candidate of picked) {
      const result = await enrichCandidate(candidate, tweet.author, config);
      if (!result) continue;
      const withSource: EnrichedWord = {
        ...result,
        sourceTweetId: tweet.id,
        sourceUrl: tweet.url,
      };
      enriched.push(withSource);
      if (!uniqueWords.has(withSource.lemma)) {
        uniqueWords.set(withSource.lemma, withSource);
      }
    }

    if (enriched.length === 0) {
      logger.warn('No words enriched for tweet', tweet.id, '— marking as processed');
    }
    insertProcessedTweet(tweet, enriched);
  }

  const words = [...uniqueWords.values()];
  let pushed = 0;

  for (const user of getAllUsers()) {
    const profile = getProfile(user.openId);
    const excluded = new Set([...profile.known, ...profile.learning, ...profile.ignored]);

    for (const word of words) {
      if (excluded.has(word.lemma)) continue;
      try {
        await sender.sendCard(user.openId, buildVocabCard(word, word.sourceUrl));
        markPushed(user.openId, word);
        pushed += 1;
      } catch (error) {
        logger.error('Failed to push card to', user.openId, 'for', word.lemma, error);
      }
    }
  }

  const nextWatermark = Math.max(watermark, getMaxCreatedTs());
  if (nextWatermark !== watermark) {
    setState('poll_watermark', String(nextWatermark));
  }

  logger.info(
    'Cycle complete:',
    candidates.length,
    'candidates,',
    words.length,
    'enriched,',
    pushed,
    'pushed',
  );

  return {
    watermark: nextWatermark,
    fetched: tweets.length,
    newTweets: fresh.length,
    candidates: candidates.length,
    enriched: words.length,
    pushed,
    words,
  };
}
