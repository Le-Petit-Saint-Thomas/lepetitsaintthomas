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

import { safeActionHref } from './format.tsx';

/**
 * What makes an email the restaurant's or Le Clos's: the same page (a small
 * centred logo above a thin rule, a title, the message, and a footer with
 * the address, the contact line and the social icons), in each brand's own
 * colours, type and images.
 */
export interface Brand {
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
  /**
   * How the page is set: centred and classic (the restaurant), or
   * editorial like Le Clos's site: the logo, titles and box set left, a
   * photo across the card, outlined buttons and an open details grid.
   */
  readonly style: 'classic' | 'editorial';
  /** A photo across the card under the logo, for the editorial style. */
  readonly hero?:
    | {
        readonly alt: string;
        readonly file: string;
        readonly height: number;
        readonly width: number;
      }
    | undefined;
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

/** One entry of a details card. */
export interface DetailItem {
  readonly label: string;
  readonly value: ReactNode;
}

const AUTOMATIC =
  'Ce message est une confirmation automatique, merci de ne pas y répondre.';

/** The page and its parts, for one brand. */
export const createLayout = (brand: Brand) => {
  const editorial = brand.style === 'editorial';
  const align = editorial ? 'left' : 'center';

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
        fontSize: editorial ? 32 : 26,
        fontStyle: brand.titleItalic ? 'italic' : 'normal',
        fontWeight: 'normal',
        lineHeight: editorial ? '38px' : '34px',
        margin: '0 0 24px',
        textAlign: align,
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

  /**
   * What the message is about, set apart: a square card in the brand's
   * soft colour, centred, an italic title above the text.
   */
  const Callout = ({
    align: textAlign = align,
    children,
    title,
  }: {
    /** Left for quoted text, a visitor's message kept as typed. */
    align?: 'center' | 'left';
    children: ReactNode;
    title?: string | undefined;
  }) => (
    <Section
      style={{
        backgroundColor: brand.box,
        margin: '8px 0 28px',
        padding: editorial ? '24px 28px 12px' : '26px 32px 14px',
        textAlign,
      }}
    >
      {title ? (
        <Text
          style={{
            ...paragraph,
            color: brand.titleColor,
            fontFamily: brand.serif,
            fontSize: 20,
            fontStyle: brand.titleItalic ? 'italic' : 'normal',
            lineHeight: '28px',
            margin: '0 0 10px',
            textAlign,
          }}
        >
          {title}
        </Text>
      ) : null}
      <Section style={{ textAlign }}>{children}</Section>
    </Section>
  );

  /** One detail: a small label above its value, like a field on a voucher. */
  const Cell = ({ label, value }: DetailItem) => (
    <>
      <Text
        style={{
          color: brand.muted,
          fontFamily: brand.font,
          fontSize: 10,
          fontWeight: 'bold',
          letterSpacing: '1.6px',
          lineHeight: '16px',
          margin: '0 0 6px',
          textTransform: 'uppercase',
        }}
      >
        {label}
      </Text>
      <Text
        style={{
          color: brand.accent,
          fontFamily: brand.serif,
          fontSize: 17,
          fontStyle: brand.valuesItalic ? 'italic' : 'normal',
          lineHeight: '24px',
          margin: 0,
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
        }}
      >
        {value}
      </Text>
    </>
  );

  /**
   * The details, as a framed card two columns wide: each item a cell, a
   * hairline between the rows and between the columns. Items left out
   * (`undefined`, `false`) are skipped.
   */
  const Details = ({
    items,
  }: {
    items: readonly (DetailItem | false | null | undefined)[];
  }) => {
    const cells = items.filter((item): item is DetailItem => Boolean(item));

    if (cells.length === 0) {
      return null;
    }

    // An odd count: the first item, the one that matters most, spans the
    // card's width, and the rest go two by two below it.
    const rows: DetailItem[][] =
      cells.length % 2 === 1 ? [cells.slice(0, 1)] : [];

    for (let index = cells.length % 2; index < cells.length; index += 2) {
      rows.push(cells.slice(index, index + 2));
    }

    const cell = (last: boolean, right: boolean) =>
      ({
        borderBottom: last ? 'none' : `1px solid ${brand.rule}`,
        borderLeft: right ? `1px solid ${brand.rule}` : 'none',
        padding: editorial ? '16px 18px 16px 0' : '18px 22px',
        paddingLeft: right && editorial ? 18 : undefined,
        verticalAlign: 'top',
        width: '50%',
      }) as const;

    return (
      <Section
        style={
          editorial
            ? {
                // Open, like the site's lists: an ink rule above and below.
                borderBottom: `1px solid ${brand.ink}`,
                borderTop: `1px solid ${brand.ink}`,
                margin: '4px 0 16px',
              }
            : { border: `1px solid ${brand.rule}`, margin: '0 0 12px' }
        }
      >
        {rows.map(([left, right], index) => {
          const last = index === rows.length - 1;

          return (
            <Row key={left?.label ?? index}>
              {right ? (
                <>
                  <Column style={cell(last, false)}>
                    {left ? <Cell {...left} /> : null}
                  </Column>
                  <Column style={cell(last, true)}>
                    <Cell {...right} />
                  </Column>
                </>
              ) : (
                <Column
                  colSpan={2}
                  style={{ ...cell(last, false), width: '100%' }}
                >
                  {left ? <Cell {...left} /> : null}
                </Column>
              )}
            </Row>
          );
        })}
      </Section>
    );
  };

  /** A button, filled with the accent colour like the newsletters'. */
  const Action = ({
    children,
    href,
  }: {
    children: ReactNode;
    href: string;
  }) => {
    const safeHref = safeActionHref(href);

    if (safeHref === undefined) {
      return null;
    }

    return (
      <Section style={{ margin: '24px 0 8px', textAlign: align }}>
        <Link
          href={safeHref}
          style={{
            // Outlined like the site's "Réserver" in the editorial style.
            backgroundColor: editorial ? 'transparent' : brand.button,
            border: `1px solid ${brand.button}`,
            color: editorial ? brand.button : '#ffffff',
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
  };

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
          <Section
            style={{
              padding: editorial ? '28px 40px 24px' : '36px 40px 24px',
              textAlign: align,
            }}
          >
            <Link href={brand.site}>
              <Img
                alt={brand.logo.alt}
                height={brand.logo.height}
                src={`${brand.images}/${brand.logo.file}`}
                style={{
                  display: 'block',
                  margin: editorial ? 0 : '0 auto',
                }}
                width={brand.logo.width}
              />
            </Link>
          </Section>
          {brand.hero ? (
            <Img
              alt={brand.hero.alt}
              height={brand.hero.height}
              src={`${brand.images}/${brand.hero.file}`}
              style={{ display: 'block', height: 'auto', width: '100%' }}
              width={brand.hero.width}
            />
          ) : null}
          <Section style={{ padding: '0 40px' }}>
            {brand.hero ? (
              <Section style={{ height: 36 }}> </Section>
            ) : (
              <Hr style={{ borderColor: brand.rule, margin: '0 0 32px' }} />
            )}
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
    Details,
    Layout,
    link,
    paragraph,
    Subtitle,
    Title,
  };
};
