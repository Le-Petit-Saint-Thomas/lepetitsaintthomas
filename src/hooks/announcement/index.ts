import useSWR from 'swr';
import { Announcement, PublicAnnouncement } from '../../types/announcement';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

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
    isLoading,
    isError: error,
    mutate,
  };
};

// Public hook - no authentication required
export const usePublicAnnouncement = () => {
  const { data, error, isLoading } = useSWR<PublicAnnouncement>(
    `${API_URL}/announcement/public`,
    fetcher
  );

  return {
    announcement: data,
    isLoading,
    isError: error,
  };
};

export const updateAnnouncement = async (
  title: string,
  content: string,
  isActive: boolean
): Promise<Announcement> => {
  const res = await fetch(`${API_URL}/announcement`, {
    method: 'PUT',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ title, content, isActive }),
  });

  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || 'Failed to update announcement');
  }

  return res.json();
};

export const toggleAnnouncement = async (): Promise<Announcement> => {
  const res = await fetch(`${API_URL}/announcement/toggle`, {
    method: 'PATCH',
    credentials: 'include',
  });

  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || 'Failed to toggle announcement');
  }

  return res.json();
};