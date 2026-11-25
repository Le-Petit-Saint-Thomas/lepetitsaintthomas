import { Link } from '@react-email/components';

import {
  Detail,
  Details,
  link,
  RestaurantLayout,
  Title,
} from '../components/restaurant-layout.tsx';

export interface NewsletterNoticeProps {
  readonly email: string;
}

/** To the restaurant: someone subscribed to the newsletter. */
export const NewsletterNotice = ({ email }: NewsletterNoticeProps) => (
  <RestaurantLayout preview={`Nouvelle inscription à la newsletter - ${email}`}>
    <Title>Nouvelle inscription à la newsletter</Title>
    <Details>
      <Detail
        label="Email"
        value={
          <Link href={`mailto:${email}`} style={link}>
            {email}
          </Link>
        }
      />
    </Details>
  </RestaurantLayout>
);

NewsletterNotice.PreviewProps = {
  email: 'jeanne@example.com',
} satisfies NewsletterNoticeProps;

// The preview server (`bun run dev`) shows a file's default export.
export default NewsletterNotice;
