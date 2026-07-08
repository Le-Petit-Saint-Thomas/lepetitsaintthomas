import axios from 'axios';
import useSWRMutation from 'swr/mutation';

import { API_URL } from '../config/api';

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
