import winston from 'winston';
import { ILogger } from '@application/interfaces';

export function buildLogger(): ILogger {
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
        const { timestamp, level, message } = info;

        const ts = timestamp.slice(0, 19).replace('T', ' ');
        return `${ts} [${level}]: ${JSON.stringify(message, null, 4)}`;
      }),
    ),
    transports: [
      new winston.transports.Console({
        silent: process.env.NODE_ENV === 'test',
      }),
    ],
  });
}
