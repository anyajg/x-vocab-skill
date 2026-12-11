import { readFileSync } from 'node:fs';
import type { Config } from '../config.js';
import type { Tweet } from '../types.js';
import { logger } from '../util/logger.js';

interface FxAuthor {
  screen_name?: string;
}

interface FxStatus {
  id?: string;
  text?: string;
  raw_text?: { text?: string };
  created_timestamp?: number;
  created_at?: string;
  url?: string;
  author?: FxAuthor;
}

interface FxResponse {
  code?: number;
  results?: FxStatus[];
  cursor?: { bottom?: string };
}

function toTweet(item: FxStatus, handle: string): Tweet | null {
  if (!item.id) return null;
  const text = item.text ?? item.raw_text?.text ?? '';
  if (!text) return null;
  const createdTimestamp =
    item.created_timestamp ??
    (item.created_at ? Math.floor(new Date(item.created_at).getTime() / 1000) : 0);

  return {
    id: item.id,
    text,
    createdTimestamp: Number.isFinite(createdTimestamp) ? createdTimestamp : 0,
    author: handle,
    url: item.url ?? `https://x.com/${handle}/status/${item.id}`,
  };
}

export function loadMockTweets(filePath: string): Tweet[] {
  const parsed = JSON.parse(readFileSync(filePath, 'utf8')) as FxResponse;
  if (parsed.code !== 200 || !Array.isArray(parsed.results)) {
    throw new Error(`Invalid fxtwitter fixture: ${filePath}`);
  }
  return parsed.results
    .map((item) => toTweet(item, item.author?.screen_name ?? 'unknown'))
    .filter((tweet): tweet is Tweet => tweet !== null);
}

export async function fetchFeedFallback(handle: string, config: Config): Promise<Tweet[]> {
  const response = await fetch(`https://fxtwitter.com/${encodeURIComponent(handle)}/feed.xml`, {
    headers: { 'User-Agent': config.FX_USER_AGENT },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) return [];

  const xml = await response.text();
  const items = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
  const tweets: Tweet[] = [];

  for (const [index, item] of items.entries()) {
    const link = item.match(/<link>([\s\S]*?)<\/link>/)?.[1]?.trim() ?? '';
    const title = (item.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? '')
      .replace(/<!\[CDATA\[|\]\]>/g, '')
      .trim();
    const pubDate = item.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1];
    const seconds = pubDate ? Math.floor(new Date(pubDate).getTime() / 1000) : 0;
    const id = link.match(/status\/(\d+)/)?.[1] ?? `rss-${handle}-${index}`;
    if (!title) continue;
    tweets.push({
      id,
      text: title,
      createdTimestamp: Number.isFinite(seconds) ? seconds : 0,
      author: handle,
      url: link,
    });
  }
  return tweets;
}

export async function fetchTweets(since: number, config: Config): Promise<Tweet[]> {
  if (config.FX_MOCK_FILE) {
    logger.info('Loading mock tweets from', config.FX_MOCK_FILE);
    return loadMockTweets(config.FX_MOCK_FILE);
  }

  const collected: Tweet[] = [];
  const seen = new Set<string>();

  for (const handle of config.accounts) {
    let failed = false;
    let cursor: string | undefined;

    for (let page = 0; page < config.FX_MAX_PAGES; page += 1) {
      const url = new URL(`https://api.fxtwitter.com/2/profile/${encodeURIComponent(handle)}/statuses`);
      url.searchParams.set('since', String(since));
      if (cursor) url.searchParams.set('cursor', cursor);

      try {
        const response = await fetch(url, {
          headers: { 'User-Agent': config.FX_USER_AGENT },
          signal: AbortSignal.timeout(15000),
        });

        if (response.status === 204) break;
        if (!response.ok) {
          logger.warn('FxTwitter returned', response.status, 'for', handle);
          failed = true;
          break;
        }

        const payload = (await response.json()) as FxResponse;
        if (payload.code !== 200 || !Array.isArray(payload.results)) {
          logger.warn('Unexpected FxTwitter payload for', handle);
          failed = true;
          break;
        }

        let reachedOlder = false;
        for (const item of payload.results) {
          if ((item.author?.screen_name ?? '').toLowerCase() !== handle.toLowerCase()) continue;
          const tweet = toTweet(item, handle);
          if (!tweet) continue;
          if (since > 0 && tweet.createdTimestamp > 0 && tweet.createdTimestamp < since) {
            reachedOlder = true;
            continue;
          }
          if (!seen.has(tweet.id)) {
            seen.add(tweet.id);
            collected.push(tweet);
          }
        }

        const nextCursor = payload.cursor?.bottom;
        if (reachedOlder || !nextCursor || nextCursor === cursor) break;
        cursor = nextCursor;
      } catch (error) {
        logger.warn('FxTwitter fetch failed for', handle, error);
        failed = true;
        break;
      }
    }

    if (failed) {
      try {
        const fallback = await fetchFeedFallback(handle, config);
        for (const tweet of fallback) {
          if (!seen.has(tweet.id)) {
            seen.add(tweet.id);
            collected.push(tweet);
          }
        }
        logger.info('RSS fallback returned', fallback.length, 'tweets for', handle);
      } catch (error) {
        logger.warn('RSS fallback failed for', handle, error);
      }
    }
  }

  return collected;
}
