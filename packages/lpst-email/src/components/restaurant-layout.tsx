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

// The restaurant's letterhead and social icons, served from the mail
// editor's CDN the previous templates were exported from.
const ASSETS = 'https://ffuiavi.stripocdn.email/content';
const LETTERHEAD = `${ASSETS}/guids/CABINET_bb5a8f53a8c7244a659e3a94474dacbadac5eb9a8b55dfcf037bc2dc0eaebc8b/images/footer.png`;

const SOCIALS = [
  {
    href: 'https://www.facebook.com/LePetitSaintThomas/',
    icon: `${ASSETS}/assets/img/social-icons/logo-white/facebook-logo-white.png`,
    name: 'Facebook',
  },
  {
    href: 'https://www.instagram.com/lepetitsaintthomas/',
    icon: `${ASSETS}/assets/img/social-icons/logo-white/instagram-logo-white.png`,
    name: 'Instagram',
  },
  {
    href: 'https://www.tripadvisor.fr/Restaurant_Review-g2260917-d2232696-Reviews-Le_petit_Saint_Thomas-La_Garnache_Vendee_Pays_de_la_Loire.html',
    icon: `${ASSETS}/assets/img/other-icons/logo-white/tripadvisor-logo-white.png`,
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
        <Section style={{ padding: '20px 20px 10px', textAlign: 'center' }}>
          <Link href="https://lepetitsaintthomas.com">
            <Img
              alt="Le Petit Saint Thomas"
              src={LETTERHEAD}
              style={{ display: 'block', margin: '0 auto', maxWidth: '100%' }}
              width={560}
            />
          </Link>
        </Section>
        <Section style={{ padding: '10px 30px 30px' }}>{children}</Section>
        <Section
          style={{ backgroundColor: restaurant.accent, padding: '20px 0' }}
        >
          <Row style={{ margin: '0 auto', width: 156 }}>
            {SOCIALS.map(({ href, icon, name }) => (
              <Column align="center" key={name} style={{ width: 52 }}>
                <Link href={href}>
                  <Img
                    alt={name}
                    height={32}
                    src={icon}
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
