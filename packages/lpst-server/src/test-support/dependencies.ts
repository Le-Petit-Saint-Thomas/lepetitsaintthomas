import type { IBookingRepository } from '@application/interfaces/i-booking-repository';
import type { INewsletterSubscriptionRepository } from '@application/interfaces/i-newsletter-repository';
import type { Dependencies } from '@presentation/container';

type Booking = Dependencies['booking'];
type BlockedDate = Dependencies['blockedDate'];
type Contact = Dependencies['contact'];
type GiftCard = Dependencies['giftCard'];
type Newsletter = Dependencies['newsletterSubscription'];

interface TestDependencyOverrides extends Partial<
  Omit<Dependencies, 'booking' | 'blockedDate' | 'contact' | 'giftCard' | 'newsletterSubscription'>
> {
  blockedDate?: {
    commands?: Partial<BlockedDate['commands']>;
    queries?: Partial<BlockedDate['queries']>;
  };
  booking?: { commands?: Partial<Booking['commands']>; queries?: Partial<Booking['queries']> };
  contact?: { commands?: Partial<Contact['commands']> };
  giftCard?: { commands?: Partial<GiftCard['commands']> };
  newsletterSubscription?: {
    commands?: Partial<Newsletter['commands']>;
    queries?: Partial<Newsletter['queries']>;
  };
}

export const unexpectedDependency = (): never => {
  throw new Error('Unexpected fixture dependency was invoked');
};

export const buildTestBookingRepository = (
  overrides: Partial<IBookingRepository> = {}
): IBookingRepository => ({
  create: unexpectedDependency,
  getById: unexpectedDependency,
  list: unexpectedDependency,
  listAllEmails: unexpectedDependency,
  ...overrides,
});

export const buildTestNewsletterRepository = (
  overrides: Partial<INewsletterSubscriptionRepository> = {}
): INewsletterSubscriptionRepository => ({
  create: unexpectedDependency,
  getById: unexpectedDependency,
  list: unexpectedDependency,
  ...overrides,
});

const ignoreLog = (): void => {
  // Test logging is intentionally silent; assertions inspect captured effects.
};

const defaults: Dependencies = {
  announcementRepository: {
    create: unexpectedDependency,
    findActive: unexpectedDependency,
    findById: unexpectedDependency,
    findFirst: unexpectedDependency,
    update: unexpectedDependency,
  },
  blockedDate: {
    commands: {
      blockDates: unexpectedDependency,
      unblockDate: unexpectedDependency,
    },
    queries: {
      listBlockedDates: unexpectedDependency,
    },
  },
  booking: {
    commands: {
      createBooking: unexpectedDependency,
    },
    queries: {
      exportBookingEmails: unexpectedDependency,
      getBooking: unexpectedDependency,
      listBooking: unexpectedDependency,
    },
  },
  contact: {
    commands: {
      createContact: unexpectedDependency,
    },
  },
  giftCard: {
    commands: {
      createGiftCard: unexpectedDependency,
    },
  },
  logger: {
    debug: ignoreLog,
    error: ignoreLog,
    info: ignoreLog,
    warn: ignoreLog,
  },
  mail: { send: unexpectedDependency },
  menuRepository: {
    create: unexpectedDependency,
    delete: unexpectedDependency,
    findAll: unexpectedDependency,
    findById: unexpectedDependency,
    findByType: unexpectedDependency,
    update: unexpectedDependency,
  },
  newsletterSubscription: {
    commands: {
      createNewsletterSubscription: unexpectedDependency,
    },
    queries: {
      getNewsletterSubscription: unexpectedDependency,
      listNewsletterSubscription: unexpectedDependency,
    },
  },
  storageService: {
    deleteFile: unexpectedDependency,
    getFile: unexpectedDependency,
    getSignedUrl: unexpectedDependency,
    uploadFile: unexpectedDependency,
  },
  userRepository: {
    create: unexpectedDependency,
    findByEmail: unexpectedDependency,
    findByGoogleId: unexpectedDependency,
    findById: unexpectedDependency,
    update: unexpectedDependency,
  },
};

export const buildTestDependencies = (overrides: TestDependencyOverrides = {}): Dependencies => ({
  ...defaults,
  ...overrides,
  blockedDate: {
    commands: { ...defaults.blockedDate.commands, ...overrides.blockedDate?.commands },
    queries: { ...defaults.blockedDate.queries, ...overrides.blockedDate?.queries },
  },
  booking: {
    commands: { ...defaults.booking.commands, ...overrides.booking?.commands },
    queries: { ...defaults.booking.queries, ...overrides.booking?.queries },
  },
  contact: { commands: { ...defaults.contact.commands, ...overrides.contact?.commands } },
  giftCard: { commands: { ...defaults.giftCard.commands, ...overrides.giftCard?.commands } },
  newsletterSubscription: {
    commands: {
      ...defaults.newsletterSubscription.commands,
      ...overrides.newsletterSubscription?.commands,
    },
    queries: {
      ...defaults.newsletterSubscription.queries,
      ...overrides.newsletterSubscription?.queries,
    },
  },
});
