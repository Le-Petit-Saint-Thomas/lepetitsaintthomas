import { Link, Section, Text } from '@react-email/components';
import type { ReactNode } from 'react';

import {
  housing,
  housingLabel,
  HousingLayout,
  housingText,
} from '../components/housing-layout.tsx';

export interface ContactEmailProps {
  readonly email: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly message: string;
  readonly phone?: string | undefined;
}

const quoted = {
  ...housingText,
  backgroundColor: housing.page,
  padding: '20px 22px',
  whiteSpace: 'pre-wrap',
} as const;

const link = { color: housing.ink } as const;

/** To the visitor: their message to Le Clos was received. */
export const ContactReceived = ({
  firstName,
  message,
}: Pick<ContactEmailProps, 'firstName' | 'message'>) => (
  <HousingLayout
    footnote="Ce message est une confirmation automatique, merci de ne pas y répondre."
    preview={`Merci ${firstName}, nous avons bien reçu votre message et reviendrons vers vous rapidement.`}
    title="Merci pour votre message"
  >
    <Section style={{ padding: '30px 48px 4px' }}>
      <Text style={housingText}>
        Bonjour {firstName},
        <br />
        <br />
        Nous avons bien reçu votre message et nous vous remercions de
        l&apos;intérêt que vous portez au Clos du Petit Saint Thomas. Nous
        reviendrons vers vous dans les meilleurs délais.
      </Text>
    </Section>
    <Section style={{ padding: '24px 48px 36px' }}>
      <Text style={housingLabel}>Votre message</Text>
      <Text style={quoted}>{message}</Text>
    </Section>
  </HousingLayout>
);

ContactReceived.PreviewProps = {
  firstName: 'Jeanne',
  message: 'Bonjour,\nAvez-vous une disponibilité en août ?',
} satisfies Pick<ContactEmailProps, 'firstName' | 'message'>;

// The preview server (`bun run dev`) shows a file's default export.
export default ContactReceived;

const Detail = ({
  children,
  label,
}: {
  children: ReactNode;
  label: string;
}) => (
  <>
    <Text style={{ ...housingLabel, margin: '0 0 4px' }}>{label}</Text>
    <Text style={{ ...housingText, margin: '0 0 18px' }}>{children}</Text>
  </>
);

/** To Le Clos: a message from the site's contact form. */
export const ContactNotice = ({
  email,
  firstName,
  lastName,
  message,
  phone,
}: ContactEmailProps) => (
  <HousingLayout
    footnote={`Répondez directement à cet e-mail pour contacter ${firstName}.`}
    preview={`Nouveau message depuis le formulaire de contact - ${firstName} ${lastName}`}
    title="Nouveau message de contact"
  >
    <Section style={{ padding: '30px 48px 4px' }}>
      <Text style={{ ...housingText, margin: '0 0 24px' }}>
        Vous avez reçu un nouveau message depuis le formulaire de contact du
        site.
      </Text>
      <Detail label="Nom">
        {firstName} {lastName}
      </Detail>
      <Detail label="E-mail">
        <Link href={`mailto:${email}`} style={link}>
          {email}
        </Link>
      </Detail>
      {phone ? (
        <Detail label="Téléphone">
          <Link href={`tel:${phone}`} style={link}>
            {phone}
          </Link>
        </Detail>
      ) : null}
    </Section>
    <Section style={{ padding: '6px 48px 36px' }}>
      <Text style={housingLabel}>Message</Text>
      <Text style={quoted}>{message}</Text>
    </Section>
  </HousingLayout>
);
