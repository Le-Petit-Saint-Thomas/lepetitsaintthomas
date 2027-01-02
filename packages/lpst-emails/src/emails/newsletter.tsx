import { Link, Text } from '@react-email/components';

import { mailtoHref } from '../components/format.tsx';
import {
  Callout,
  link,
  paragraph,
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
    <Text style={{ ...paragraph, textAlign: 'center' }}>
      Une personne vient de s’inscrire à la newsletter depuis le site :
    </Text>
    <Callout>
      <Text
        style={{
          ...paragraph,
          fontSize: 20,
          fontStyle: 'italic',
          lineHeight: '28px',
          margin: '0 0 14px',
          textAlign: 'center',
        }}
      >
        <Link href={mailtoHref(email)} style={link}>
          {email}
        </Link>
      </Text>
    </Callout>
    <Text style={{ ...paragraph, margin: 0, textAlign: 'center' }}>
      Pensez à l’ajouter à la liste d’envoi de la prochaine newsletter.
    </Text>
  </RestaurantLayout>
);

NewsletterNotice.PreviewProps = {
  email: 'jeanne@example.com',
} satisfies NewsletterNoticeProps;

// The preview server (`bun run dev`) shows a file's default export.
export default NewsletterNotice;
