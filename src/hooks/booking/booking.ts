import axios from 'axios';
import useSWRMutation from 'swr/mutation';

const fetcher = async (url: string, { arg }: { arg: object }) => {
  console.log({ url, arg });
  const res = await axios.post(url, arg).then((res) => res.data);
  return res;
};

export const useCreateBooking = () => {
  const { data, trigger, error } = useSWRMutation(
    'http://localhost:4000/booking/',
    fetcher
  );

  return {
    booking: data,
    mutate: trigger,
    isError: error,
  };
};
