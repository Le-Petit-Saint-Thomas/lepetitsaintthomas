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

// The images, served by Le Clos's own site from
// packages/lpst-housing/public/email: an email client fetches them when the
// message is opened, so they must stay at these addresses. PNGs drawn at
// twice the size shown.
// LPST_EMAIL_IMAGES_HOUSING points previews at images not released yet
// (a local server of public/email); unset, the emails use the site's own.
const IMAGES =
  process.env['LPST_EMAIL_IMAGES_HOUSING'] ??
  'https://leclosdupetitsaintthomas.com/email';

export const housing = {
  accent: '#a8c5d6',
  hairline: '1px solid rgba(23, 15, 11, 0.1)',
  ink: '#170f0b',
  muted: '#7a6f6a',
  page: '#ede9e4',
  sans: 'Arial, Helvetica, sans-serif',
  serif: "Georgia, 'Times New Roman', serif",
} as const;

export const housingText = {
  color: housing.ink,
  fontFamily: housing.sans,
  fontSize: 15,
  lineHeight: '24px',
  margin: 0,
} as const;

export const housingLabel = {
  color: housing.muted,
  fontFamily: housing.sans,
  fontSize: 11,
  letterSpacing: 1,
  margin: '0 0 10px',
  textTransform: 'uppercase',
} as const;

const plainLink = { color: housing.ink, textDecoration: 'none' } as const;

const SOCIALS = [
  {
    href: 'https://www.instagram.com/leclosdupetitsaintthomas/',
    icon: 'instagram.png',
    name: 'Instagram',
  },
  {
    href: 'https://www.facebook.com/leclosdupetitsaintthomas',
    icon: 'facebook.png',
    name: 'Facebook',
  },
] as const;

/**
 * Le Clos du Petit Saint Thomas: a white card on linen, the badge above the
 * title, and the sky-blue footer with the logo, the social icons and the
 * address, centred.
 */
export const HousingLayout = ({
  children,
  footnote,
  preview,
  title,
}: {
  children: ReactNode;
  footnote: string;
  preview: string;
  title: string;
}) => (
  <Html dir="ltr" lang="fr">
    <Head />
    <Preview>{preview}</Preview>
    <Body
      style={{ backgroundColor: housing.page, margin: 0, padding: '40px 16px' }}
    >
      <Container
        style={{
          backgroundColor: '#ffffff',
          border: housing.hairline,
          maxWidth: 600,
          width: '100%',
        }}
      >
        <Section
          style={{ borderBottom: housing.hairline, padding: '40px 48px 30px' }}
        >
          <Img
            alt="Le Clos du Petit Saint Thomas"
            height={60}
            src={`${IMAGES}/badge.png`}
            style={{ display: 'block', margin: '0 0 24px' }}
            width={60}
          />
          <Heading
            as="h1"
            style={{
              color: housing.ink,
              fontFamily: housing.serif,
              fontSize: 30,
              fontWeight: 400,
              lineHeight: '34px',
              margin: 0,
            }}
          >
            {title}
          </Heading>
        </Section>
        {children}
        <Section
          style={{
            backgroundColor: housing.accent,
            padding: '44px 48px 38px',
            textAlign: 'center',
          }}
        >
          <Img
            alt="Le Clos du Petit Saint Thomas"
            height={57}
            src={`${IMAGES}/logo-ink.png`}
            style={{ display: 'block', margin: '0 auto 32px', maxWidth: '55%' }}
            width={170}
          />
          <Hr
            style={{
              borderColor: 'rgba(23, 15, 11, 0.15)',
              borderStyle: 'solid',
              borderWidth: '1px 0 0',
              margin: 0,
            }}
          />
          <Text
            style={{
              ...housingText,
              color: 'rgba(23, 15, 11, 0.7)',
              fontSize: 11,
              letterSpacing: 2,
              lineHeight: '16px',
              margin: '30px 0 12px',
              textTransform: 'uppercase',
            }}
          >
            Suivez-nous
          </Text>
          <Row style={{ margin: '0 auto', width: 92 }}>
            {SOCIALS.map(({ href, icon, name }) => (
              <Column key={name} style={{ padding: '0 11px', width: 24 }}>
                <Link href={href} style={{ textDecoration: 'none' }}>
                  <Img
                    alt={name}
                    height={24}
                    src={`${IMAGES}/${icon}`}
                    style={{ display: 'block' }}
                    width={24}
                  />
                </Link>
              </Column>
            ))}
          </Row>
          <Text
            style={{
              ...housingText,
              fontFamily: housing.serif,
              fontSize: 17,
              lineHeight: '22px',
              margin: '28px 0 12px',
            }}
          >
            16 Grand Rue, 85710 La Garnache
          </Text>
          <Text
            style={{
              ...housingText,
              fontSize: 12,
              letterSpacing: 0.5,
              lineHeight: '20px',
            }}
          >
            <Link
              href="mailto:contact@leclosdupetitsaintthomas.com"
              style={plainLink}
            >
              contact@leclosdupetitsaintthomas.com
            </Link>
            <br />
            <Link href="tel:+33251490599" style={plainLink}>
              02 51 49 05 99
            </Link>
          </Text>
          <Text
            style={{
              ...housingText,
              color: 'rgba(23, 15, 11, 0.55)',
              fontSize: 11,
              lineHeight: '16px',
              margin: '30px 0 0',
            }}
          >
            {footnote}
          </Text>
        </Section>
      </Container>
    </Body>
  </Html>
);
