import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadMockTweets } from '../src/tweets/fetcher.js';

const fixture = fileURLToPath(new URL('./fixtures/tweet.json', import.meta.url));

describe('fxtwitter fetcher', () => {
  it('maps a fxtwitter v2 fixture to tweets', () => {
    const tweets = loadMockTweets(fixture);
    expect(tweets).toHaveLength(3);
    expect(tweets[0]?.id).toBe('1001');
    expect(tweets[0]?.createdTimestamp).toBe(1730000000);
    expect(tweets[0]?.author).toBe('karpathy');
    expect(tweets[2]?.author).toBe('someone');
  });
});
