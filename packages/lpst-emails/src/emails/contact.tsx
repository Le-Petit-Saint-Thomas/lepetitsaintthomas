import { Link, Text } from '@react-email/components';

import { mailtoHref, multilineText, telHref } from '../components/format.tsx';
import {
  Callout,
  Details,
  HousingLayout,
  link,
  paragraph,
  Title,
} from '../components/housing-layout.tsx';

export interface ContactEmailProps {
  readonly email: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly message: string;
  readonly phone?: string | undefined;
}

// The visitor's own words, kept as typed: line breaks and all.
const quoted = {
  ...paragraph,
  fontSize: 15,
  whiteSpace: 'pre-wrap',
  wordBreak: 'break-word',
} as const;

/** To the visitor: their message to Le Clos was received. */
export const ContactReceived = ({
  firstName,
}: Pick<ContactEmailProps, 'firstName' | 'message'>) => (
  <HousingLayout
    note="Une question ? Écrivez-nous à contact@leclosdupetitsaintthomas.com."
    preview={`Merci ${firstName}, nous avons bien reçu votre message et reviendrons vers vous rapidement.`}
  >
    <Title>Merci pour votre message</Title>
    <Text style={{ ...paragraph, margin: '0 0 6px' }}>
      Bonjour {firstName},
    </Text>
    <Text style={paragraph}>
      Nous avons bien reçu votre message et nous vous remercions de
      l&apos;intérêt que vous portez au Clos du Petit Saint Thomas. Nous
      reviendrons vers vous dans les meilleurs délais.
    </Text>
  </HousingLayout>
);

ContactReceived.PreviewProps = {
  firstName: 'Jeanne',
  message: 'Bonjour,\nAvez-vous une disponibilité en août ?',
} satisfies Pick<ContactEmailProps, 'firstName' | 'message'>;

// The preview server (`bun run dev`) shows a file's default export.
export default ContactReceived;

/** To Le Clos: a message from the site's contact form. */
export const ContactNotice = ({
  email,
  firstName,
  lastName,
  message,
  phone,
}: ContactEmailProps) => {
  const hasPhone = phone !== undefined && phone.trim() !== '';
  const phoneHref = hasPhone ? telHref(phone) : undefined;

  return (
    <HousingLayout
      // Le Clos answers this one: it must not say "ne pas y répondre".
      automatic={false}
      note={`Répondez directement à cet e-mail pour contacter ${firstName}.`}
      preview={`Nouveau message depuis le formulaire de contact - ${firstName} ${lastName}`}
    >
      <Title>Nouveau message de contact</Title>
      <Text style={paragraph}>
        Vous avez reçu un nouveau message depuis le formulaire de contact du
        site.
      </Text>
      <Details
        items={[
          { label: 'Nom', value: `${firstName} ${lastName}` },
          {
            label: 'E-mail',
            value: (
              <Link href={mailtoHref(email)} style={link}>
                {email}
              </Link>
            ),
          },
          hasPhone
            ? {
                label: 'Téléphone',
                value:
                  phoneHref === undefined ? (
                    phone
                  ) : (
                    <Link href={phoneHref} style={link}>
                      {phone}
                    </Link>
                  ),
              }
            : undefined,
        ]}
      />
      <Callout align="left" title="Message">
        <Text style={quoted}>{multilineText(message)}</Text>
      </Callout>
    </HousingLayout>
  );
};
