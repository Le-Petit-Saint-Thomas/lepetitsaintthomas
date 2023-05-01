import { asFunction, asValue, Resolver } from 'awilix';
import { PrismaClient } from '@prisma/client';
import * as Interfaces from 'src/application/interfaces';
import * as repositories from './repositories';
import { buildLogger } from './logger';

export type Dependencies = {
  db: PrismaClient;
  logger: Interfaces.ILogger;
  bookingRepository: Interfaces.IBookingRepository;
};

export const buildInfrastructure = (): {
  [dependency in keyof Dependencies]: Resolver<Dependencies[dependency]>;
} => {
  const logger = buildLogger();
  const db = new PrismaClient();

  db.$connect().catch(() => {
    logger.error({ detail: 'Failed to establish a connection to the database!' });
    process.exit(1);
  });

  return {
    db: asValue(db),
    logger: asValue(logger),
    bookingRepository: asFunction(repositories.buildBookingRepository).singleton(),
  };
};
