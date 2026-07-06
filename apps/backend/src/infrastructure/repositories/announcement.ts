import { PrismaClient } from '@prisma/client';
import { IAnnouncementRepository } from '@application/interfaces';
import { Announcement, CreateAnnouncementInput, UpdateAnnouncementInput } from '@domain/entities';

type Dependencies = {
  db: PrismaClient;
};

export const buildAnnouncementRepository = ({ db }: Dependencies): IAnnouncementRepository => ({
  findActive: async (): Promise<Announcement | null> => {
    const announcement = await db.announcement.findFirst({
      where: { isActive: true },
      orderBy: { updatedAt: 'desc' },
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

  create: async (input: CreateAnnouncementInput): Promise<Announcement> => {
    const announcement = await db.announcement.create({ data: input });
    return announcement;
  },

  update: async (id: string, input: UpdateAnnouncementInput): Promise<Announcement> => {
    const announcement = await db.announcement.update({
      where: { id },
      data: input,
    });
    return announcement;
  },
});
