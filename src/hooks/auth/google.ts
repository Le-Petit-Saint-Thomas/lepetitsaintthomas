import axios from 'axios';
import getConfig from 'next/config';
import useSWR from 'swr';

const fetcher = (url: string) =>
  axios.get(url, { withCredentials: true }).then((res) => res.data);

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
  const { publicRuntimeConfig } = getConfig();

  const { data, error, isLoading, mutate } = useSWR<AuthStatus>(
    `${publicRuntimeConfig.SERVER_API_URL}/auth/status`,
    fetcher,
    {
      revalidateOnFocus: true,
      shouldRetryOnError: false,
    },
  );

  const login = () => {
    // Redirect to Google OAuth endpoint
    window.location.href = `${publicRuntimeConfig.SERVER_API_URL}/auth/google`;
  };

  const logout = async () => {
    try {
      await axios.post(`${publicRuntimeConfig.SERVER_API_URL}/auth/logout`, {}, { withCredentials: true });
      mutate({ authenticated: false });
    } catch (err) {
      console.error('Logout failed:', err);
    }
  };

  return {
    user: data?.user,
    isAuthenticated: data?.authenticated ?? false,
    isLoading,
    isError: error,
    login,
    logout,
    mutate,
  };
};
