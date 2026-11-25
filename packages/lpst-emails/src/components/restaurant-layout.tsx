import {
  Body,
  Column,
  Container,
  Head,
  Html,
  Img,
  Link,
  Preview,
  Row,
  Section,
} from '@react-email/components';
import type { ReactNode } from 'react';

// The wordmark, served by the restaurant's own site
// (packages/lpst-restaurant/public/email): an email client fetches it when
// the message is opened, so it must stay at this address. A PNG, because
// mail clients do not draw SVG.
const WORDMARK = 'https://lepetitsaintthomas.com/email/logo.png';

// Plain links: no icon to fetch, nothing a mail client can block.
const SOCIALS = [
  { href: 'https://www.facebook.com/LePetitSaintThomas/', name: 'Facebook' },
  {
    href: 'https://www.instagram.com/lepetitsaintthomas/',
    name: 'Instagram',
  },
  {
    href: 'https://www.tripadvisor.fr/Restaurant_Review-g2260917-d2232696-Reviews-Le_petit_Saint_Thomas-La_Garnache_Vendee_Pays_de_la_Loire.html',
    name: 'Tripadvisor',
  },
] as const;

export const restaurant = {
  accent: '#ce6328',
  font: "arial, 'helvetica neue', helvetica, sans-serif",
  ink: '#333333',
  page: '#fafafa',
} as const;

/** Le Petit Saint Thomas: letterhead, a white sheet, and the rust footer. */
export const RestaurantLayout = ({
  children,
  preview,
}: {
  children: ReactNode;
  preview: string;
}) => (
  <Html dir="ltr" lang="fr">
    <Head />
    <Preview>{preview}</Preview>
    <Body
      style={{
        backgroundColor: restaurant.page,
        fontFamily: restaurant.font,
        margin: 0,
        padding: 0,
      }}
    >
      <Container
        style={{ backgroundColor: '#ffffff', maxWidth: 600, width: '100%' }}
      >
        <Section style={{ padding: '30px 20px 14px', textAlign: 'center' }}>
          <Link href="https://lepetitsaintthomas.com">
            <Img
              alt="Le Petit Saint Thomas"
              height={40}
              src={WORDMARK}
              style={{ display: 'block', margin: '0 auto', maxWidth: '100%' }}
              width={280}
            />
          </Link>
        </Section>
        <Section style={{ padding: '10px 30px 30px' }}>{children}</Section>
        <Section
          style={{ backgroundColor: restaurant.accent, padding: '20px 0' }}
        >
          <Row style={{ margin: '0 auto', width: 330 }}>
            {SOCIALS.map(({ href, name }) => (
              <Column align="center" key={name} style={{ width: 110 }}>
                <Link
                  href={href}
                  style={{
                    color: '#ffffff',
                    fontSize: 13,
                    letterSpacing: 1,
                    textDecoration: 'none',
                    textTransform: 'uppercase',
                  }}
                >
                  {name}
                </Link>
              </Column>
            ))}
          </Row>
        </Section>
      </Container>
    </Body>
  </Html>
);
