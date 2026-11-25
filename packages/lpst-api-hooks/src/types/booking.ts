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

export const CATEGORY_LABELS: Partial<Record<Booking['category'], string>> = {
  CATERING: 'Traiteur',
  RESTAURANT: 'Restaurant',
};

export interface BookingListResponse {
  bookings: Booking[];
  count: number;
  pageNumber: number;
  pageSize: number;
}

/**
 * Fields consumed by POST /booking, before the server adds its identity, and
 * the Turnstile token the API asks for once its secret key is set.
 */
export type CreateBookingRequest = TurnstileFields &
  Pick<
    Booking,
    | 'arrivalDate'
    | 'category'
    | 'comment'
    | 'email'
    | 'eventLocation'
    | 'firstName'
    | 'lastName'
    | 'phone'
    | 'seats'
  >;

export interface TurnstileFields {
  turnstileToken?: string | undefined;
}

export type CreateBookingResponse = Pick<Booking, 'id'>;
