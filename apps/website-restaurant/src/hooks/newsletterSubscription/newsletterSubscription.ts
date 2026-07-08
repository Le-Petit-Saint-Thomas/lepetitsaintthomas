import axios from 'axios';
import useSWRMutation from 'swr/mutation';

import { API_URL } from '@lpst/api-hooks/config';

const fetcher = async (url: string, { arg }: { arg: object }) => {
  return await axios.post(url, arg).then((res) => res.data);
};

export const useCreateNewsletterSubscription = () => {
  const { data, trigger, error, isMutating } = useSWRMutation(
    `${API_URL}/newsletterSubscription`,
    fetcher
  );

  return {
    newsletterSubscription: data,
    createNewsletterSubscription: trigger,
    isError: error,
    isMutating,
  };
};
