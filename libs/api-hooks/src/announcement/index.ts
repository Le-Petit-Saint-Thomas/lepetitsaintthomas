import useSWR from 'swr';
import type { SWRConfiguration } from 'swr';

import { API_URL } from '../config/api';
import type { Announcement, PublicAnnouncement } from '../types/announcement';

const fetcher = async (url: string) => {
  const res = await fetch(url, { credentials: 'include' });
  if (!res.ok) {
    throw new Error('Failed to fetch');
  }
  return res.json();
};

// Admin hook - requires authentication
export const useAnnouncement = () => {
  const { data, error, isLoading, mutate } = useSWR<Announcement>(
    `${API_URL}/announcement`,
    fetcher
  );

  return {
    announcement: data,
    isError: error,
    isLoading,
    mutate,
  };
};

// Public hook - no authentication required
export const usePublicAnnouncement = (
  options?: SWRConfiguration<PublicAnnouncement>
) => {
  const { data, error, isLoading } = useSWR<PublicAnnouncement>(
    `${API_URL}/announcement/public`,
    fetcher,
    options
  );

  return {
    announcement: data,
    isError: error,
    isLoading,
  };
};

export const updateAnnouncement = async (
  title: string,
  content: string,
  isActive: boolean
): Promise<Announcement> => {
  const res = await fetch(`${API_URL}/announcement`, {
    body: JSON.stringify({ content, isActive, title }),
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
    },
    method: 'PUT',
  });

  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || 'Failed to update announcement');
  }

  return res.json();
};

export const toggleAnnouncement = async (): Promise<Announcement> => {
  const res = await fetch(`${API_URL}/announcement/toggle`, {
    credentials: 'include',
    method: 'PATCH',
  });

  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || 'Failed to toggle announcement');
  }

  return res.json();
};
