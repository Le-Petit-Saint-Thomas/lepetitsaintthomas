import axios from 'axios';
import useSWR from 'swr';

// API base URL - uses environment variable or defaults to localhost
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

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
  const { data, error, isLoading, mutate } = useSWR<AuthStatus>(
    `${API_URL}/auth/status`,
    fetcher,
    {
      revalidateOnFocus: true,
      shouldRetryOnError: false,
    },
  );

  const login = () => {
    // Redirect to Google OAuth endpoint
    window.location.href = `${API_URL}/auth/google`;
  };

  const logout = async () => {
    try {
      await axios.post(`${API_URL}/auth/logout`, {}, { withCredentials: true });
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

// Higher-order component for protected pages
export const getApiUrl = () => API_URL;

