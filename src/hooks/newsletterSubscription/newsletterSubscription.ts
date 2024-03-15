import axios from 'axios';
import useSWRMutation from 'swr/mutation';

const fetcher = async (url: string, { arg }: { arg: object }) => {
  return await axios.post(url, arg).then((res) => res.data);
};

export const useCreateNewsletterSubscription = () => {
  const { data, trigger, error, isMutating } = useSWRMutation(
    `${process.env.SERVER_API_URL}/newsletterSubscription`,
    fetcher
  );

  return {
    newsletterSubscription: data,
    createNewsletterSubscription: trigger,
    isError: error,
    isMutating,
  };
};
