import 'dotenv/config';
import { z } from 'zod';

const envBoolean = z
  .string()
  .default('false')
  .transform((value) => value.toLowerCase() === 'true' || value === '1');

const EnvSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  DATABASE_PATH: z.string().min(1).default('./data/vocab.sqlite'),

  FEISHU_APP_ID: z.string().default(''),
  FEISHU_APP_SECRET: z.string().default(''),
  FEISHU_ENCRYPT_KEY: z.string().default(''),
  FEISHU_VERIFICATION_TOKEN: z.string().default(''),
  FEISHU_MOCK: envBoolean,

  LLM_BASE_URL: z.string().url().default('https://api.openai.com/v1'),
  LLM_API_KEY: z.string().default(''),
  LLM_MODEL: z.string().default('gpt-4o-mini'),
  LLM_TIMEOUT_MS: z.coerce.number().int().positive().default(30000),
  LLM_MOCK: envBoolean,

  FX_ACCOUNTS: z.string().default(''),
  FX_USER_AGENT: z.string().default('x-vocab-skill/1.0'),
  FX_MAX_PAGES: z.coerce.number().int().positive().default(3),
  FX_MOCK_FILE: z.string().default(''),

  FETCH_CRON: z.string().default('0 */6 * * *'),
  WORDS_PER_TWEET: z.coerce.number().int().positive().default(2),
});

export type Config = z.infer<typeof EnvSchema> & { accounts: string[] };

export function loadConfig(): Config {
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(
      `Invalid environment configuration:\n${JSON.stringify(parsed.error.format(), null, 2)}`,
    );
  }

  const accounts = parsed.data.FX_ACCOUNTS.split(',')
    .map((handle) => handle.trim().replace(/^@/, ''))
    .filter(Boolean);

  return { ...parsed.data, accounts };
}
