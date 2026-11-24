import axios from 'axios';
import { useCallback } from 'react';
import useSWR from 'swr';

import { API_URL } from '../config/api';

const fetcher = async (url: string) => {
  const response = await axios.get<AuthStatus>(url, { withCredentials: true });

  return response.data;
};

const login = () => {
  window.location.href = `${API_URL}/auth/google`;
};

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  firstName: string;
  lastName: string;
  picture?: string;
}

export interface AuthStatus {
  authenticated: boolean;
  user?: AuthUser;
}

export const useGoogleAuth = () => {
  const { data, error, isLoading, mutate } = useSWR<AuthStatus>(
    `${API_URL}/auth/status`,
    fetcher,
    {
      revalidateOnFocus: true,
      shouldRetryOnError: false,
    }
  );

  const logout = useCallback(async () => {
    try {
      await axios.post(`${API_URL}/auth/logout`, {}, { withCredentials: true });
      mutate({ authenticated: false });
    } catch (logoutError) {
      console.error('Logout failed:', logoutError);
    }
  }, [mutate]);

  return {
    isAuthenticated: data?.authenticated ?? false,
    isError: error,
    isLoading,
    login,
    logout,
    mutate,
    user: data?.user,
  };
};
