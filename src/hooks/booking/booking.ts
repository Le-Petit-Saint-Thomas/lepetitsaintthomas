import axios from 'axios';
import useSWRMutation from 'swr/mutation';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

const fetcher = async (url: string, { arg }: { arg: object }) => {
  return await axios.post(url, arg).then((res) => res.data);
};

export const useCreateBooking = () => {
  const { data, trigger, error, isMutating } = useSWRMutation(
    `${API_URL}/booking`,
    fetcher,
  );

  return {
    booking: data,
    createBooking: trigger,
    isError: error,
    isMutating,
  };
};
