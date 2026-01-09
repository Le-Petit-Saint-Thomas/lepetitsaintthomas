export interface Announcement {
  id: string;
  title: string;
  content: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type CreateAnnouncementInput = Omit<Announcement, 'id' | 'createdAt' | 'updatedAt'>;
export type UpdateAnnouncementInput = Partial<CreateAnnouncementInput>;
