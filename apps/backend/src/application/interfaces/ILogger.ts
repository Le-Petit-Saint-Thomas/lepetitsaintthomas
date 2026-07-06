type LogMethod = (message: { [key: string]: unknown }) => void;

export interface ILogger {
  debug: LogMethod;
  error: LogMethod;
  info: LogMethod;
  warn: LogMethod;
}
