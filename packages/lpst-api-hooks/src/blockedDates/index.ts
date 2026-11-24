import useSWR from 'swr';

import { API_URL } from '../config/api';
import type { BlockedDatesResponse } from '../types/blocked-date';

const fetcher = async (url: string) => {
  const res = await fetch(url, { credentials: 'include' });

  if (!res.ok) {
    throw new Error('Failed to fetch');
  }

  return res.json();
};

/** Local-timezone `YYYY-MM-DD` for a Date — the calendar-day format the API speaks. */
export const toIsoDay = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');

  return `${y}-${m}-${day}`;
};

/** Parse a `YYYY-MM-DD` string into a local Date at midnight (for calendar matching). */
export const fromIsoDay = (s: string): Date => {
  const [y, m, d] = s.split('-').map(Number);

  return new Date(y, m - 1, d);
};

const buildUrl = (from?: string, to?: string) => {
  const params = new URLSearchParams();

  if (from) {
    params.set('from', from);
  }

  if (to) {
    params.set('to', to);
  }

  const qs = params.toString();

  return `${API_URL}/blocked-dates${qs ? `?${qs}` : ''}`;
};

// Admin hook — list blocked dates, optionally within a [from, to] range.
export const useBlockedDates = (from?: string, to?: string) => {
  const { data, error, isLoading, mutate } = useSWR<BlockedDatesResponse>(
    buildUrl(from, to),
    fetcher
  );

  return {
    blockedDates: data?.blockedDates || [],
    isError: error,
    isLoading,
    mutate,
  };
};

// Public hook — GET /blocked-dates is public; the booking calendar uses it to hide days.
export const usePublicBlockedDates = (from?: string, to?: string) => {
  const { data, error, isLoading } = useSWR<BlockedDatesResponse>(
    buildUrl(from, to),
    fetcher
  );

  return {
    blockedDates: data?.blockedDates || [],
    isError: error,
    isLoading,
  };
};

// POST accepts a single `date`, a `dates` array, or a `from`/`to` range, plus an
// optional `reason` — supply exactly one of the three date forms (idempotent).
export interface BlockDatesInput {
  date?: string;
  dates?: string[];
  from?: string;
  to?: string;
  reason?: string;
}

export const blockDates = async (input: BlockDatesInput) => {
  const res = await fetch(`${API_URL}/blocked-dates`, {
    body: JSON.stringify(input),
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
    },
    method: 'POST',
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw new Error(error.error || error.title || 'Failed to block dates');
  }

  return res.json();
};

export const unblockDate = async (date: string): Promise<void> => {
  const res = await fetch(`${API_URL}/blocked-dates/${date}`, {
    credentials: 'include',
    method: 'DELETE',
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw new Error(error.error || error.title || 'Failed to unblock date');
  }
};
