export interface Booking {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  seats?: number;
  arrivalDate?: string;
  eventLocation?: string;
  comment?: string;
  category: 'RESTAURANT' | 'WINEBAR' | 'CATERING';
  createdAt: string;
  updatedAt: string;
}

export const CATEGORY_LABELS: Record<string, string> = {
  RESTAURANT: 'Restaurant',
  CATERING: 'Traiteur',
};

export interface BookingListResponse {
  bookings: Booking[];
  count: number;
  pageNumber: number;
  pageSize: number;
}
