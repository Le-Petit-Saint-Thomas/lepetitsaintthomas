import useSWR from 'swr';
import { BookingListResponse } from '../../types/booking';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

const fetcher = async (url: string) => {
  const res = await fetch(url, { credentials: 'include' });
  if (!res.ok) {
    throw new Error('Failed to fetch');
  }
  return res.json();
};

// Admin hook - requires authentication
export const useBookings = (pageNumber: number, pageSize: number) => {
  const { data, error, isLoading, mutate } = useSWR<BookingListResponse>(
    `${API_URL}/booking?pageNumber=${pageNumber}&pageSize=${pageSize}`,
    fetcher,
  );

  return {
    data,
    isLoading,
    isError: error,
    mutate,
  };
};

export const exportBookingEmailsCsv = async (): Promise<void> => {
  const res = await fetch(`${API_URL}/booking/export/emails`, {
    credentials: 'include',
  });

  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || 'Failed to export emails');
  }

  const blob = await res.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'booking-emails.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
};
