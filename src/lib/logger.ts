/**
 * Minimal structured logger. Writes JSON lines so a log drain can parse them.
 * Swap for pino in production if richer transports are needed.
 */
type Level = "debug" | "info" | "warn" | "error";

interface LogEntry {
  level: Level;
  message: string;
  time: string;
  context?: Record<string, unknown>;
}

function write(level: Level, message: string, context?: Record<string, unknown>): void {
  const entry: LogEntry = { level, message, time: new Date().toISOString(), context };
  const line = JSON.stringify(entry);
  if (level === "error" || level === "warn") {
    process.stderr.write(`${line}\n`);
  } else if (process.env.NODE_ENV !== "production") {
    process.stdout.write(`${line}\n`);
  }
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unexpected error";
}

export const logger = {
  debug: (message: string, context?: Record<string, unknown>) =>
    write("debug", message, context),
  info: (message: string, context?: Record<string, unknown>) =>
    write("info", message, context),
  warn: (message: string, context?: Record<string, unknown>) =>
    write("warn", message, context),
  error: (message: string, error?: unknown, context?: Record<string, unknown>) =>
    write("error", message, { ...context, error: errorMessage(error) }),
};
