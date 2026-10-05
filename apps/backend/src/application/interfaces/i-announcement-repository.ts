import type {
  Announcement,
  CreateAnnouncementInput,
  UpdateAnnouncementInput,
} from '@domain/entities/announcement';

export interface IAnnouncementRepository {
  findActive: () => Promise<Announcement | null>;
  findById: (id: string) => Promise<Announcement | null>;
  findFirst: () => Promise<Announcement | null>;
  create: (input: CreateAnnouncementInput) => Promise<Announcement>;
  update: (id: string, input: UpdateAnnouncementInput) => Promise<Announcement>;
}
