import useSWR from 'swr';

import { API_URL } from '../config/api';
import type {
  GiftCardAnalyticsParams,
  GiftCardAnalyticsResponse,
} from '../types/gift-card';

const fetcher = async (url: string): Promise<GiftCardAnalyticsResponse> => {
  const res = await fetch(url, { credentials: 'include' });

  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw new Error(
      error.error || error.title || 'Failed to fetch gift card analytics'
    );
  }

  return res.json();
};

export const buildGiftCardAnalyticsUrl = (
  params: GiftCardAnalyticsParams
): string => {
  const search = new URLSearchParams({
    from: params.from,
    to: params.to,
  });

  if (params.compareYear !== undefined) {
    search.set('compareYear', String(params.compareYear));
  }

  return `${API_URL}/gift-card/analytics?${search.toString()}`;
};

// Admin hook — requires authentication
export const useGiftCardAnalytics = (
  params: GiftCardAnalyticsParams | null
) => {
  const { data, error, isLoading, isValidating, mutate } =
    useSWR<GiftCardAnalyticsResponse>(
      params ? buildGiftCardAnalyticsUrl(params) : null,
      fetcher
    );

  return {
    data,
    isError: error,
    isLoading,
    isValidating,
    mutate,
  };
};
