import type { IAnnouncementRepository } from '@application/interfaces/i-announcement-repository';
import type { IBlockedDateRepository } from '@application/interfaces/i-blocked-date-repository';
import type { IBookingRepository } from '@application/interfaces/i-booking-repository';
import type { IGiftCardRepository } from '@application/interfaces/i-gift-card-repository';
import type { ILogger } from '@application/interfaces/i-logger';
import type { IMail } from '@application/interfaces/i-mail';
import type { IMenuRepository } from '@application/interfaces/i-menu-repository';
import type { INewsletterSubscriptionRepository } from '@application/interfaces/i-newsletter-repository';
import type { IStorageService } from '@application/interfaces/i-storage-service';
import type { IUserRepository } from '@application/interfaces/i-user-repository';
import { PrismaClient } from '@prisma/client';
import type { Resolver } from 'awilix';
import { asFunction, asValue } from 'awilix';

import { buildLogger } from './logger/index';
import { buildMailSender } from './mail/index';
import { buildAnnouncementRepository } from './repositories/announcement';
import { buildBlockedDateRepository } from './repositories/blocked-date';
import { buildBookingRepository } from './repositories/booking';
import { buildGiftCardRepository } from './repositories/gift-card';
import { buildMenuRepository } from './repositories/menu';
import { buildNewsletterSubscriptionRepository } from './repositories/newsletter-subscription';
import { buildUserRepository } from './repositories/user';
import { buildStorageService } from './storage/s3';

export interface Dependencies {
  db: PrismaClient;
  mail: IMail;
  logger: ILogger;
  bookingRepository: IBookingRepository;
  newsletterSubscriptionRepository: INewsletterSubscriptionRepository;
  giftCardRepository: IGiftCardRepository;
  userRepository: IUserRepository;
  menuRepository: IMenuRepository;
  storageService: IStorageService;
  announcementRepository: IAnnouncementRepository;
  blockedDateRepository: IBlockedDateRepository;
}

type DependencyResolvers = {
  [Dependency in keyof Dependencies]: Resolver<Dependencies[Dependency]>;
};

const connectDatabase = async (db: PrismaClient, logger: ILogger): Promise<void> => {
  try {
    await db.$connect();
    logger.info({ message: 'Successfully connected to the database!' });
  } catch (error) {
    logger.error({ context: 'Failed to establish a connection to the database!', error });
    process.exit(1);
  }
};

export const buildInfrastructure = (): DependencyResolvers => {
  const logger = buildLogger();
  const db = new PrismaClient();

  void connectDatabase(db, logger);

  return {
    announcementRepository: asFunction(buildAnnouncementRepository).singleton(),
    blockedDateRepository: asFunction(buildBlockedDateRepository).singleton(),
    bookingRepository: asFunction(buildBookingRepository).singleton(),
    db: asValue(db),
    giftCardRepository: asFunction(buildGiftCardRepository).singleton(),
    logger: asValue(logger),
    mail: asFunction(buildMailSender).singleton(),
    menuRepository: asFunction(buildMenuRepository).singleton(),
    newsletterSubscriptionRepository: asFunction(buildNewsletterSubscriptionRepository).singleton(),
    storageService: asFunction(buildStorageService).singleton(),
    userRepository: asFunction(buildUserRepository).singleton(),
  };
};
