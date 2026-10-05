import type { ILogger } from '@application/interfaces/i-logger';
import winston from 'winston';

export const buildLogger = (): ILogger => {
  winston.addColors({
    alert: 'magenta',
    debug: 'blue',
    error: 'red',
    info: 'cyan',
    warning: 'yellow',
  });
  return winston.createLogger({
    format: winston.format.combine(
      winston.format.colorize(),
      winston.format.timestamp(),
      winston.format.splat(),
      winston.format.printf((info) => {
        const { timestamp, level, message, ...rest } = info;
        const ts = timestamp.slice(0, 19).replace('T', ' ');
        // If there are additional properties (error, context, etc.), include them
        const hasExtra = Object.keys(rest).length > 0;
        if (hasExtra) {
          return `${ts} [${level}]: ${JSON.stringify(message)} ${JSON.stringify(rest, null, 2)}`;
        }
        return `${ts} [${level}]: ${JSON.stringify(message)}`;
      })
    ),
    transports: [
      new winston.transports.Console({
        silent: process.env.NODE_ENV === 'test',
      }),
    ],
  });
};
