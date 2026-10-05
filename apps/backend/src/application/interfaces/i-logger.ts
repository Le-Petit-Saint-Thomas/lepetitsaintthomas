export interface LogEntry {
  context?: object | string;
  customerName?: string;
  error?: unknown;
  giftId?: string;
  input?: object;
  message?: unknown;
  output?: object;
  stack?: string;
}

type LogMethod = (message: LogEntry) => void;

export interface ILogger {
  debug: LogMethod;
  error: LogMethod;
  info: LogMethod;
  warn: LogMethod;
}
