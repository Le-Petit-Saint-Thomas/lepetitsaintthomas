import axios from 'axios';
import getConfig from 'next/config';
import useSWRMutation from 'swr/mutation';

const fetcher = async (url: string, { arg }: { arg: object }) => {
  return await axios.post(url, arg).then((res) => res.data);
};

export const useCreateNewsletterSubscription = () => {
  const { publicRuntimeConfig } = getConfig()

  const { apiUrl} = publicRuntimeConfig;

  console.log({ publicRuntimeConfig, apiUrl })

  const { data, trigger, error, isMutating } = useSWRMutation(
    `${apiUrl}/newsletterSubscription`,
    fetcher
  );

  return {
    newsletterSubscription: data,
    createNewsletterSubscription: trigger,
    isError: error,
    isMutating,
  };
};
