export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const rank: Record<LogLevel, number> = { debug: 0, info: 1, warn: 2, error: 3 };

let current: LogLevel = 'info';

export function setLogLevel(level: LogLevel): void {
  current = level;
}

function emit(level: LogLevel, args: unknown[]): void {
  if (rank[level] < rank[current]) return;
  const prefix = `[${new Date().toISOString()}] ${level.toUpperCase()}`;
  const write = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
  write(prefix, ...args);
}

export const logger = {
  debug: (...args: unknown[]) => emit('debug', args),
  info: (...args: unknown[]) => emit('info', args),
  warn: (...args: unknown[]) => emit('warn', args),
  error: (...args: unknown[]) => emit('error', args),
};
