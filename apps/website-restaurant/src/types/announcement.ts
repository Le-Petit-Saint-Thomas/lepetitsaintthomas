export interface Announcement {
    id: string | null;
    title: string;
    content: string;
    isActive: boolean;
    createdAt?: string;
    updatedAt?: string;
  }
  
  export interface PublicAnnouncement {
    active: boolean;
    title?: string;
    content?: string;
  }