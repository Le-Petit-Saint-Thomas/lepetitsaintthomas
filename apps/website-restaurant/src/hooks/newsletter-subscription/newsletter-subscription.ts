import { API_URL } from '@lpst/api-hooks/config';
import axios from 'axios';
import useSWRMutation from 'swr/mutation';

const fetcher = async (url: string, { arg }: { arg: object }) =>
  await axios.post(url, arg).then((res) => res.data);

export const useCreateNewsletterSubscription = () => {
  const { data, trigger, error, isMutating } = useSWRMutation(
    `${API_URL}/newsletterSubscription`,
    fetcher
  );

  return {
    createNewsletterSubscription: trigger,
    isError: error,
    isMutating,
    newsletterSubscription: data,
  };
};
