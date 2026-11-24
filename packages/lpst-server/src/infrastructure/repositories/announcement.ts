import type { IAnnouncementRepository } from '@application/interfaces/i-announcement-repository';
import type {
  Announcement,
  CreateAnnouncementInput,
  UpdateAnnouncementInput,
} from '@domain/entities/announcement';
import type { PrismaClient } from '@prisma/client';

interface Dependencies {
  db: PrismaClient;
}

export const buildAnnouncementRepository = ({ db }: Dependencies): IAnnouncementRepository => ({
  create: async (input: CreateAnnouncementInput): Promise<Announcement> => {
    const announcement = await db.announcement.create({ data: input });
    return announcement;
  },

  findActive: async (): Promise<Announcement | null> => {
    const announcement = await db.announcement.findFirst({
      orderBy: { updatedAt: 'desc' },
      where: { isActive: true },
    });
    return announcement;
  },

  findById: async (id: string): Promise<Announcement | null> => {
    const announcement = await db.announcement.findUnique({ where: { id } });
    return announcement;
  },

  findFirst: async (): Promise<Announcement | null> => {
    const announcement = await db.announcement.findFirst({
      orderBy: { createdAt: 'desc' },
    });
    return announcement;
  },

  update: async (id: string, input: UpdateAnnouncementInput): Promise<Announcement> => {
    const announcement = await db.announcement.update({
      data: input,
      where: { id },
    });
    return announcement;
  },
});
