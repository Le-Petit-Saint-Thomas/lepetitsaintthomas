import {
  Body,
  Column,
  Container,
  Head,
  Heading,
  Html,
  Img,
  Link,
  Preview,
  Row,
  Section,
  Text,
} from '@react-email/components';
import type { ReactNode } from 'react';

const SITE = 'https://leclosdupetitsaintthomas.com';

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

/** Le Clos du Petit Saint Thomas: a white card on linen, with the badge. */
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
            src={`${SITE}/icons/badge.png`}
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
            backgroundColor: housing.page,
            borderTop: `3px solid ${housing.accent}`,
            padding: '30px 48px',
          }}
        >
          <Img
            alt="Le Clos du Petit Saint Thomas"
            src={`${SITE}/logos/logo-ink.png`}
            style={{ display: 'block', margin: '0 0 18px' }}
            width={150}
          />
          <Text style={{ ...housingLabel, margin: '0 0 8px' }}>
            Suivez-nous
          </Text>
          <Row style={{ margin: '0 0 18px', width: 72 }}>
            <Column style={{ width: 36 }}>
              <Link href="https://www.instagram.com/leclosdupetitsaintthomas/">
                <Img
                  alt="Instagram"
                  height={24}
                  src={`${SITE}/icons/instagram.png`}
                  width={24}
                />
              </Link>
            </Column>
            <Column style={{ width: 36 }}>
              <Link href="https://www.facebook.com/leclosdupetitsaintthomas">
                <Img
                  alt="Facebook"
                  height={24}
                  src={`${SITE}/icons/facebook.png`}
                  width={24}
                />
              </Link>
            </Column>
          </Row>
          <Text style={{ ...housingText, fontSize: 13, lineHeight: '20px' }}>
            16 Grand Rue, 85710 La Garnache
            <br />
            <Link
              href="mailto:contact@leclosdupetitsaintthomas.com"
              style={{ color: housing.ink }}
            >
              contact@leclosdupetitsaintthomas.com
            </Link>
            <br />
            <Link href="tel:+33251490599" style={{ color: housing.ink }}>
              02 51 49 05 99
            </Link>
          </Text>
          <Text
            style={{
              ...housingText,
              color: housing.muted,
              fontSize: 12,
              lineHeight: '18px',
              margin: '18px 0 0',
            }}
          >
            {footnote}
          </Text>
        </Section>
      </Container>
    </Body>
  </Html>
);
