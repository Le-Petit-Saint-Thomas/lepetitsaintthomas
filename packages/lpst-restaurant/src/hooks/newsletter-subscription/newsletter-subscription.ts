import axios from 'axios';
import { API_URL } from 'lpst-api-hooks/config';
import useSWRMutation from 'swr/mutation';

/** POST /newsletterSubscription, with the Turnstile token once the API asks for one. */
interface NewsletterSubscriptionRequest {
  email: string;
  turnstileToken?: string | undefined;
}

const fetcher = async (
  url: string,
  { arg }: { arg: NewsletterSubscriptionRequest }
) => await axios.post(url, arg).then((res) => res.data);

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
