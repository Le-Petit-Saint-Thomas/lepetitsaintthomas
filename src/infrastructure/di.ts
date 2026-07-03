import { asFunction, asValue, Resolver } from 'awilix';
import { PrismaClient } from '@prisma/client';
import * as Interfaces from '@application/interfaces';
import * as repositories from './repositories';
import { buildStorageService } from './storage';
import { buildLogger } from './logger';
import { buildMailSender } from './mail';

export type Dependencies = {
  db: PrismaClient;
  mail: Interfaces.IMail;
  logger: Interfaces.ILogger;
  bookingRepository: Interfaces.IBookingRepository;
  newsletterSubscriptionRepository: Interfaces.INewsletterSubscriptionRepository;
  giftCardRepository: Interfaces.IGiftCardRepository;
  userRepository: Interfaces.IUserRepository;
  menuRepository: Interfaces.IMenuRepository;
  storageService: Interfaces.IStorageService;
  announcementRepository: Interfaces.IAnnouncementRepository;
  blockedDateRepository: Interfaces.IBlockedDateRepository;
};

export const buildInfrastructure = (): {
  [dependency in keyof Dependencies]: Resolver<Dependencies[dependency]>;
} => {
  const logger = buildLogger();
  const db = new PrismaClient();

  db.$connect()
    .then(() => logger.info({ message: 'Successfully connected to the database!' }))
    .catch((err) => {
      logger.error({ context: 'Failed to establish a connection to the database!', err });
      process.exit(1);
    });

  return {
    db: asValue(db),
    logger: asValue(logger),
    mail: asFunction(buildMailSender).singleton(),
    bookingRepository: asFunction(repositories.buildBookingRepository).singleton(),
    newsletterSubscriptionRepository: asFunction(
      repositories.buildNewsletterSubscriptionRepository,
    ).singleton(),
    giftCardRepository: asFunction(repositories.buildGiftCardRepository).singleton(),
    userRepository: asFunction(repositories.buildUserRepository).singleton(),
    menuRepository: asFunction(repositories.buildMenuRepository).singleton(),
    storageService: asFunction(buildStorageService).singleton(),
    announcementRepository: asFunction(repositories.buildAnnouncementRepository).singleton(),
    blockedDateRepository: asFunction(repositories.buildBlockedDateRepository).singleton(),
  };
};
