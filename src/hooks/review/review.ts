import axios from 'axios';
import useSWR from 'swr';

const fetcher = (url: string) => axios.get(url).then((res) => res.data);

export const useListReview = () => {
  const { data, error, isLoading } = useSWR(
    'https://businessprofileperformance.googleapis.com/v4/{parent=accounts/*/locations/*}/reviews',
    fetcher
  );

  return {
    user: data,
    isLoading,
    isError: error,
  };
};
