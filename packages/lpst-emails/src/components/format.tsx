import { Fragment } from 'react';
import type { ReactNode } from 'react';

const CONTROL_CHARS = /\p{Cc}/gu;

/**
 * Keeps an email subject on a single header line: collapses CR/LF into a
 * space and drops remaining control characters so user-supplied values can
 * never inject headers or fail strict MIME builders.
 */
export const sanitizeSubject = (subject: string): string =>
  subject
    .replaceAll(/[\r\n]+/gu, ' ')
    .replaceAll(CONTROL_CHARS, '')
    .trim();

/**
 * Builds a safe `mailto:` href: strips control characters and percent-encodes
 * query/fragment/whitespace delimiters (`?`, `#`, `&`, `%`, whitespace) so an
 * address cannot inject mailto parameters, while leaving valid bare addresses
 * and Make `{{...}}` expressions untouched byte for byte.
 */
export const mailtoHref = (email: string): string => {
  const cleaned = email.trim().replaceAll(CONTROL_CHARS, '');
  const encoded = cleaned.replaceAll(/[%?#&\s]/gu, (character) =>
    encodeURIComponent(character)
  );

  return `mailto:${encoded}`;
};

/**
 * Builds a safe `tel:` href from a phone string: strips any URI parameter or
 * query suffix and keeps only an optional leading `+` plus dialable characters
 * (`0-9`, `*`, `#`). Returns `undefined` when no digit is present.
 */
export const telHref = (phone: string): string | undefined => {
  const trimmed = phone.trim().replaceAll(CONTROL_CHARS, '');
  const beforeParams = trimmed.split(/[;?#]/u, 1)[0] ?? '';
  const hasPlus = beforeParams.startsWith('+');
  const digits = beforeParams.replaceAll(/[^0-9*#]/gu, '');

  if (!/\d/u.test(digits)) {
    return undefined;
  }

  return `tel:${hasPlus ? '+' : ''}${digits}`;
};

/**
 * Allows only `http:` / `https:` URLs with no whitespace or control characters
 * for call-to-action buttons, blocking `javascript:`, `data:`, `vbscript:`, etc.
 */
export const safeActionHref = (href: string): string | undefined => {
  const trimmed = href.trim();

  if (!/^https?:\/\//iu.test(trimmed) || /[\s\p{Cc}]/u.test(trimmed)) {
    return undefined;
  }

  return trimmed;
};

/**
 * Renders user-supplied multi-line text with explicit `<br />` tags so line
 * breaks survive both Outlook HTML rendering and plain-text conversion.
 */
export const multilineText = (text: string): ReactNode => {
  const lines = text.split(/\r\n|\r|\n/u);

  if (lines.length === 1) {
    return text;
  }

  return lines.map((line, index) => (
    <Fragment key={`${index}-${line.slice(0, 16)}`}>
      {index > 0 ? <br /> : null}
      {line}
    </Fragment>
  ));
};
