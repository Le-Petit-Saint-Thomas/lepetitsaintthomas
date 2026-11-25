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

const SITE = 'https://lepetitsaintthomas.com';

// The images, served by the restaurant's own site from
// packages/lpst-restaurant/public/email: an email client fetches them when
// the message is opened, so they must stay at these addresses. PNGs drawn
// at twice the size shown, because mail clients do not draw SVG.
// LPST_EMAIL_IMAGES_RESTAURANT points previews at images not released yet
// (a local server of public/email); unset, the emails use the site's own.
const IMAGES = process.env['LPST_EMAIL_IMAGES_RESTAURANT'] ?? `${SITE}/email`;

const SOCIALS = [
  {
    href: 'https://www.facebook.com/LePetitSaintThomas/',
    icon: 'facebook.png',
    name: 'Facebook',
  },
  {
    href: 'https://www.instagram.com/lepetitsaintthomas/',
    icon: 'instagram.png',
    name: 'Instagram',
  },
  {
    href: 'https://www.tripadvisor.fr/Restaurant_Review-g2260917-d2232696-Reviews-Le_petit_Saint_Thomas-La_Garnache_Vendee_Pays_de_la_Loire.html',
    icon: 'tripadvisor.png',
    name: 'TripAdvisor',
  },
] as const;

export const restaurant = {
  accent: '#ce6328',
  /** The light box the guest's emails end on ("Vous avez une question ?"). */
  cream: '#f4efe9',
  font: "arial, 'helvetica neue', helvetica, sans-serif",
  ink: '#333333',
  page: '#fafafa',
} as const;

const band = { backgroundColor: restaurant.accent } as const;

/**
 * Le Petit Saint Thomas, as its emails looked since they were made with
 * Stripo: on a light grey page, a white sheet between two rust bands, the
 * large white logo in the first and the social icons in the last.
 */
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
        padding: '40px 0',
      }}
    >
      <Container
        style={{ backgroundColor: '#ffffff', maxWidth: 600, width: '100%' }}
      >
        <Section style={{ ...band, padding: '25px 20px', textAlign: 'center' }}>
          <Link href={SITE}>
            <Img
              alt="Le Petit Saint Thomas - Bar à vins, Restaurant, Traiteur, Villas"
              height={155}
              src={`${IMAGES}/header.png`}
              style={{ display: 'block', margin: '0 auto', maxWidth: '100%' }}
              width={460}
            />
          </Link>
        </Section>
        <Section style={{ padding: '35px 35px 40px' }}>{children}</Section>
        <Section style={{ ...band, padding: '35px 20px' }}>
          <Row style={{ margin: '0 auto', width: 176 }}>
            {SOCIALS.map(({ href, icon, name }, index) => (
              <Column
                key={name}
                style={{
                  paddingRight: index === SOCIALS.length - 1 ? 0 : 40,
                  width: 32,
                }}
                valign="top"
              >
                <Link href={href}>
                  <Img
                    alt={name}
                    height={32}
                    src={`${IMAGES}/${icon}`}
                    style={{ display: 'block' }}
                    title={name}
                    width={32}
                  />
                </Link>
              </Column>
            ))}
          </Row>
        </Section>
      </Container>
    </Body>
  </Html>
);
