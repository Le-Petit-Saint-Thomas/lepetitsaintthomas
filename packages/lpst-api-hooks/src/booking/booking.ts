import axios from 'axios';
import useSWRMutation from 'swr/mutation';

import { API_URL } from '../config/api';
import type {
  CreateBookingRequest,
  CreateBookingResponse,
} from '../types/booking';

const fetcher = async (url: string, { arg }: { arg: CreateBookingRequest }) => {
  const response = await axios.post<CreateBookingResponse>(url, arg);

  return response.data;
};

/**
 * POST /booking. For a `RESTAURANT` booking the API validates `arrivalDate`
 * against the service hours in `Europe/Paris` and answers 400 when it falls
 * outside one, so callers must send the Paris wall-clock instant rather than
 * one built from the device timezone (see the restaurant site's
 * `src/lib/arrival-date.ts`). `CATERING` is not restricted.
 */
export const useCreateBooking = () => {
  const { data, trigger, error, isMutating } = useSWRMutation(
    `${API_URL}/booking`,
    fetcher
  );

  return {
    booking: data,
    createBooking: trigger,
    isError: error,
    isMutating,
  };
};
