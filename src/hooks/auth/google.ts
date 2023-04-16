import axios from 'axios';
import useSWR from 'swr';

const fetcher = (url: string) => axios.get(url).then((res) => res.data);

export const useGoogleAuth = () => {
  const { data, error, isLoading } = useSWR(
    'http://localhost:4000/auth/google',
    fetcher
  );

  return {
    user: data,
    isLoading,
    isError: error,
  };
};
