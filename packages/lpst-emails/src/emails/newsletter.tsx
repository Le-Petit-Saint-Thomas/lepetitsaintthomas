import { Text } from '@react-email/components';

import {
  restaurant,
  RestaurantLayout,
} from '../components/restaurant-layout.tsx';

export interface NewsletterNoticeProps {
  readonly email: string;
}

/** To the restaurant: someone subscribed to the newsletter. */
export const NewsletterNotice = ({ email }: NewsletterNoticeProps) => (
  <RestaurantLayout preview={`Nouvelle inscription à la newsletter - ${email}`}>
    <Text
      style={{
        color: restaurant.ink,
        fontSize: 16,
        lineHeight: '24px',
        margin: 0,
      }}
    >
      Nouvelle inscription à la newsletter - {email}
    </Text>
  </RestaurantLayout>
);

NewsletterNotice.PreviewProps = {
  email: 'jeanne@example.com',
} satisfies NewsletterNoticeProps;

// The preview server (`bun run dev`) shows a file's default export.
export default NewsletterNotice;
