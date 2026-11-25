import {
  Body,
  Column,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Img,
  Link,
  Preview,
  Row,
  Section,
  Text,
} from '@react-email/components';
import type { ReactNode } from 'react';

const SITE = 'https://lepetitsaintthomas.com';

// The images, served by the restaurant's own site from
// packages/lpst-restaurant/public/email: an email client fetches them when
// the message is opened, so they must stay at these addresses. PNGs drawn
// at twice the size shown, because mail clients do not draw SVG.
// LPST_EMAIL_IMAGES_RESTAURANT points previews at images not released yet
// (a local server of public/email); unset, the emails use the site's own.
const IMAGES = process.env['LPST_EMAIL_IMAGES_RESTAURANT'] ?? `${SITE}/email`;

/**
 * Le Petit Saint Thomas's emails, after the gift card's email the restaurant
 * liked: a white page, Georgia, rust for what matters, a thin rule between
 * the logo and the message, and the address in small grey at the end.
 */
export const restaurant = {
  accent: '#c85a17',
  /** The box that holds what the message is about. */
  cream: '#f5ebe0',
  font: "Georgia, 'Palatino', 'Times New Roman', serif",
  ink: '#4a4a4a',
  muted: '#8a8178',
  rule: '#e4dad0',
} as const;

const SOCIALS = [
  {
    href: 'https://www.facebook.com/LePetitSaintThomas/',
    icon: 'facebook-rust.png',
    name: 'Facebook',
  },
  {
    href: 'https://www.instagram.com/lepetitsaintthomas/',
    icon: 'instagram-rust.png',
    name: 'Instagram',
  },
  {
    href: 'https://www.tripadvisor.fr/Restaurant_Review-g2260917-d2232696-Reviews-Le_petit_Saint_Thomas-La_Garnache_Vendee_Pays_de_la_Loire.html',
    icon: 'tripadvisor-rust.png',
    name: 'TripAdvisor',
  },
] as const;

/** The paragraph style of the restaurant's emails. */
export const paragraph = {
  color: restaurant.ink,
  fontFamily: restaurant.font,
  fontSize: 16,
  lineHeight: '26px',
  margin: '0 0 14px',
} as const;

/** A link in the body: rust, not underlined. */
export const link = {
  color: restaurant.accent,
  textDecoration: 'none',
} as const;

const footerText = {
  color: restaurant.muted,
  fontFamily: restaurant.font,
  fontSize: 13,
  lineHeight: '20px',
  margin: 0,
  textAlign: 'center',
} as const;

/** The message's title: rust, italic, centered. */
export const Title = ({ children }: { children: ReactNode }) => (
  <Heading
    as="h1"
    style={{
      color: restaurant.accent,
      fontFamily: restaurant.font,
      fontSize: 26,
      fontStyle: 'italic',
      fontWeight: 'normal',
      lineHeight: '34px',
      margin: '0 0 28px',
      textAlign: 'center',
    }}
  >
    {children}
  </Heading>
);

/** A subtitle inside the message. */
export const Subtitle = ({ children }: { children: ReactNode }) => (
  <Heading
    as="h2"
    style={{
      color: restaurant.ink,
      fontFamily: restaurant.font,
      fontSize: 18,
      fontWeight: 'normal',
      lineHeight: '26px',
      margin: '28px 0 12px',
    }}
  >
    {children}
  </Heading>
);

/** The cream box with a rust edge, for what the message is about. */
export const Callout = ({
  children,
  title,
}: {
  children: ReactNode;
  title?: string | undefined;
}) => (
  <Section
    style={{
      backgroundColor: restaurant.cream,
      borderLeft: `4px solid ${restaurant.accent}`,
      margin: '8px 0 24px',
      padding: '20px 22px 6px',
    }}
  >
    {title ? (
      <Text
        style={{
          ...paragraph,
          color: restaurant.accent,
          fontSize: 19,
          margin: '0 0 10px',
        }}
      >
        {title}
      </Text>
    ) : null}
    {children}
  </Section>
);

/** One line of a details table: a small-caps label, the value on the right. */
export const Detail = ({
  label,
  value,
}: {
  label: string;
  value: ReactNode;
}) => (
  <Row style={{ borderBottom: `1px solid ${restaurant.rule}` }}>
    <Column style={{ padding: '14px 0', verticalAlign: 'top', width: '45%' }}>
      <Text
        style={{
          color: restaurant.ink,
          fontFamily: restaurant.font,
          fontSize: 11,
          fontWeight: 'bold',
          letterSpacing: '1.2px',
          lineHeight: '18px',
          margin: 0,
          textTransform: 'uppercase',
        }}
      >
        {label}
      </Text>
    </Column>
    <Column
      align="right"
      style={{ padding: '14px 0', textAlign: 'right', verticalAlign: 'top' }}
    >
      <Text
        style={{
          color: restaurant.accent,
          fontFamily: restaurant.font,
          fontSize: 16,
          fontStyle: 'italic',
          lineHeight: '22px',
          margin: 0,
          whiteSpace: 'pre-wrap',
        }}
      >
        {value}
      </Text>
    </Column>
  </Row>
);

/** A details table: rows of `Detail`, ruled between. */
export const Details = ({ children }: { children: ReactNode }) => (
  <Section style={{ margin: '0 0 8px' }}>{children}</Section>
);

/** A button-like link, rust on white. */
export const Action = ({
  children,
  href,
}: {
  children: ReactNode;
  href: string;
}) => (
  <Section style={{ margin: '24px 0 8px', textAlign: 'center' }}>
    <Link
      href={href}
      style={{
        border: `1px solid ${restaurant.accent}`,
        color: restaurant.accent,
        display: 'inline-block',
        fontFamily: restaurant.font,
        fontSize: 13,
        letterSpacing: '1.5px',
        padding: '12px 22px',
        textDecoration: 'none',
        textTransform: 'uppercase',
      }}
    >
      {children}
    </Link>
  </Section>
);

export const RestaurantLayout = ({
  children,
  note,
  preview,
}: {
  children: ReactNode;
  /** A line in italics above the address, for the guest's emails. */
  note?: ReactNode;
  preview: string;
}) => (
  <Html dir="ltr" lang="fr">
    <Head />
    <Preview>{preview}</Preview>
    <Body
      style={{
        backgroundColor: '#ffffff',
        fontFamily: restaurant.font,
        margin: 0,
        padding: '32px 0',
      }}
    >
      <Container style={{ maxWidth: 600, padding: '0 24px', width: '100%' }}>
        <Section style={{ padding: '8px 0 24px', textAlign: 'center' }}>
          <Link href={SITE}>
            <Img
              alt="Le Petit Saint Thomas, restaurant"
              height={62}
              src={`${IMAGES}/logo-restaurant.png`}
              style={{ display: 'block', margin: '0 auto' }}
              width={170}
            />
          </Link>
        </Section>
        <Hr style={{ borderColor: restaurant.rule, margin: '0 0 32px' }} />
        <Section>{children}</Section>
        <Hr style={{ borderColor: restaurant.rule, margin: '40px 0 28px' }} />
        <Section style={{ padding: '0 0 16px' }}>
          {note ? (
            <Text
              style={{
                ...footerText,
                color: restaurant.accent,
                fontStyle: 'italic',
                margin: '0 0 18px',
              }}
            >
              {note}
            </Text>
          ) : null}
          <Text style={footerText}>
            25 rue de Lattre de Tassigny · 85710 La Garnache
          </Text>
          <Text style={{ ...footerText, margin: '0 0 18px' }}>
            <Link
              href="tel:+33251490599"
              style={{ ...link, color: restaurant.muted }}
            >
              02 51 49 05 99
            </Link>
            {' · '}
            <Link
              href="mailto:contact@lepetitsaintthomas.com"
              style={{ ...link, color: restaurant.muted }}
            >
              contact@lepetitsaintthomas.com
            </Link>
          </Text>
          <Row style={{ margin: '0 auto', width: 120 }}>
            {SOCIALS.map(({ href, icon, name }) => (
              <Column align="center" key={name} style={{ width: 40 }}>
                <Link href={href}>
                  <Img
                    alt={name}
                    height={24}
                    src={`${IMAGES}/${icon}`}
                    style={{ display: 'block', margin: '0 auto' }}
                    title={name}
                    width={24}
                  />
                </Link>
              </Column>
            ))}
          </Row>
          <Text
            style={{
              ...footerText,
              fontSize: 11,
              fontStyle: 'italic',
              lineHeight: '17px',
              margin: '22px 0 0',
            }}
          >
            Ce message est une confirmation automatique, merci de ne pas y
            répondre.
          </Text>
        </Section>
      </Container>
    </Body>
  </Html>
);
