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

/**
 * What makes an email the restaurant's or Le Clos's: the same page (a small
 * centred logo above a thin rule, a title, the message, and a footer with
 * the address, the contact line and the social icons), in each brand's own
 * colours, type and images.
 */
export interface Brand {
  /** Colour of the box's edge, and of a band above the logo when `band`. */
  readonly edge: string;
  /** Text that matters: titles' colour when `titleColor` is unset, values, links. */
  readonly accent: string;
  /** A coloured strip across the top of the card, if the brand has one. */
  readonly band?: string | undefined;
  /** The page around the white card (the newsletters' framing). */
  readonly page: string;
  /** The filled buttons. */
  readonly button: string;
  /** The box that holds what the message is about. */
  readonly box: string;
  readonly ink: string;
  readonly muted: string;
  readonly rule: string;
  /** Body text. */
  readonly font: string;
  /** Titles, values and the footer. */
  readonly serif: string;
  /** Titles in italics. */
  readonly titleItalic: boolean;
  /** Values in the details table in italics (the restaurant) or upright (Le Clos). */
  readonly valuesItalic: boolean;
  readonly titleColor: string;
  /** Where the images are served (the site's public/email folder). */
  readonly images: string;
  readonly logo: {
    readonly alt: string;
    readonly file: string;
    readonly height: number;
    readonly width: number;
  };
  readonly site: string;
  readonly address: string;
  readonly email: string;
  readonly phone: { readonly label: string; readonly tel: string };
  readonly socials: readonly {
    readonly file: string;
    readonly href: string;
    readonly name: string;
  }[];
}

const AUTOMATIC =
  'Ce message est une confirmation automatique, merci de ne pas y répondre.';

/** A details table: rows of `Detail`, ruled between. The same for every brand. */
const Details = ({ children }: { children: ReactNode }) => (
  <Section style={{ margin: '0 0 8px' }}>{children}</Section>
);

/** The page and its parts, for one brand. */
export const createLayout = (brand: Brand) => {
  const paragraph = {
    color: brand.ink,
    fontFamily: brand.font,
    fontSize: 16,
    lineHeight: '26px',
    margin: '0 0 14px',
  } as const;

  const link = { color: brand.accent, textDecoration: 'none' } as const;

  const footerText = {
    color: brand.muted,
    fontFamily: brand.serif,
    fontSize: 13,
    lineHeight: '20px',
    margin: 0,
    textAlign: 'center',
  } as const;

  /** The message's title, centred. */
  const Title = ({ children }: { children: ReactNode }) => (
    <Heading
      as="h1"
      style={{
        color: brand.titleColor,
        fontFamily: brand.serif,
        fontSize: 26,
        fontStyle: brand.titleItalic ? 'italic' : 'normal',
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
  const Subtitle = ({ children }: { children: ReactNode }) => (
    <Heading
      as="h2"
      style={{
        color: brand.ink,
        fontFamily: brand.serif,
        fontSize: 18,
        fontWeight: 'normal',
        lineHeight: '26px',
        margin: '28px 0 12px',
      }}
    >
      {children}
    </Heading>
  );

  /** The box with a coloured edge, for what the message is about. */
  const Callout = ({
    children,
    title,
  }: {
    children: ReactNode;
    title?: string | undefined;
  }) => (
    <Section
      style={{
        backgroundColor: brand.box,
        borderLeft: `4px solid ${brand.edge}`,
        margin: '8px 0 24px',
        padding: '20px 22px 6px',
      }}
    >
      {title ? (
        <Text
          style={{
            ...paragraph,
            color: brand.accent,
            fontFamily: brand.serif,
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
  const Detail = ({ label, value }: { label: string; value: ReactNode }) => (
    <Row style={{ borderBottom: `1px solid ${brand.rule}` }}>
      <Column style={{ padding: '14px 0', verticalAlign: 'top', width: '45%' }}>
        <Text
          style={{
            color: brand.ink,
            fontFamily: brand.font,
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
            color: brand.accent,
            fontFamily: brand.serif,
            fontSize: 16,
            fontStyle: brand.valuesItalic ? 'italic' : 'normal',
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

  /** A button, filled with the accent colour like the newsletters'. */
  const Action = ({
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
          backgroundColor: brand.button,
          color: '#ffffff',
          display: 'inline-block',
          fontFamily: brand.font,
          fontSize: 13,
          letterSpacing: '1.5px',
          padding: '13px 26px',
          textDecoration: 'none',
          textTransform: 'uppercase',
        }}
      >
        {children}
      </Link>
    </Section>
  );

  const Layout = ({
    automatic = true,
    children,
    note,
    preview,
  }: {
    /** End on "merci de ne pas y répondre" (unset where a reply is wanted). */
    automatic?: boolean;
    children: ReactNode;
    /** A line in italics above the address. */
    note?: ReactNode;
    preview: string;
  }) => (
    <Html dir="ltr" lang="fr">
      <Head />
      <Preview>{preview}</Preview>
      <Body
        style={{
          backgroundColor: brand.page,
          fontFamily: brand.font,
          margin: 0,
          padding: '32px 12px',
        }}
      >
        <Container
          style={{
            backgroundColor: '#ffffff',
            borderTop: brand.band ? `6px solid ${brand.band}` : undefined,
            maxWidth: 600,
            width: '100%',
          }}
        >
          <Section style={{ padding: '36px 40px 0' }}>
            <Section style={{ padding: '0 0 24px', textAlign: 'center' }}>
              <Link href={brand.site}>
                <Img
                  alt={brand.logo.alt}
                  height={brand.logo.height}
                  src={`${brand.images}/${brand.logo.file}`}
                  style={{ display: 'block', margin: '0 auto' }}
                  width={brand.logo.width}
                />
              </Link>
            </Section>
            <Hr style={{ borderColor: brand.rule, margin: '0 0 32px' }} />
            <Section>{children}</Section>
            <Hr style={{ borderColor: brand.rule, margin: '40px 0 28px' }} />
            <Section style={{ padding: '0 0 36px' }}>
              {note ? (
                <Text
                  style={{
                    ...footerText,
                    color: brand.accent,
                    fontStyle: 'italic',
                    margin: '0 0 20px',
                  }}
                >
                  {note}
                </Text>
              ) : null}
              <Text
                style={{
                  ...footerText,
                  color: brand.ink,
                  fontFamily: brand.font,
                  fontSize: 11,
                  fontWeight: 'bold',
                  letterSpacing: '1.5px',
                  margin: '0 0 8px',
                  textTransform: 'uppercase',
                }}
              >
                Nous contacter
              </Text>
              <Text style={footerText}>{brand.address}</Text>
              <Text style={{ ...footerText, margin: '0 0 20px' }}>
                <Link
                  href={`tel:${brand.phone.tel}`}
                  style={{ ...link, color: brand.muted }}
                >
                  {brand.phone.label}
                </Link>
                {' · '}
                <Link
                  href={`mailto:${brand.email}`}
                  style={{ ...link, color: brand.muted }}
                >
                  {brand.email}
                </Link>
              </Text>
              <Row
                style={{ margin: '0 auto', width: brand.socials.length * 40 }}
              >
                {brand.socials.map(({ file, href, name }) => (
                  <Column align="center" key={name} style={{ width: 40 }}>
                    <Link href={href}>
                      <Img
                        alt={name}
                        height={24}
                        src={`${brand.images}/${file}`}
                        style={{ display: 'block', margin: '0 auto' }}
                        title={name}
                        width={24}
                      />
                    </Link>
                  </Column>
                ))}
              </Row>
            </Section>
          </Section>
        </Container>
        {automatic ? (
          <Text
            style={{
              ...footerText,
              color: brand.accent,
              fontSize: 11,
              fontStyle: 'italic',
              lineHeight: '17px',
              margin: '18px auto 0',
              maxWidth: 600,
            }}
          >
            {AUTOMATIC}
          </Text>
        ) : null}
      </Body>
    </Html>
  );

  return {
    Action,
    Callout,
    Detail,
    Details,
    Layout,
    link,
    paragraph,
    Subtitle,
    Title,
  };
};
