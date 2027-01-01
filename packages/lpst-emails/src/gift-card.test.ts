// The gift-card emails are rendered once, with Make expressions for values
// (lpst-automation's scenario), and Make fills them in when it sends them.
// Make only reads an expression it finds byte for byte: React must leave
// every `{{…}}` as it was given, in the text and in the attributes.
import { describe, expect, test } from 'vitest';

import { giftCardEmail, giftCardNoticeEmail } from './index.ts';

const customer = {
  boxName: '{{9.item_name1}}',
  firstName: '{{12.data.firstName}}',
  giftId: '{{16.data.giftId}}',
  validUntil: '{{11.dateValiditeFR}}',
};

const notice = {
  amount: '{{17.montantFR}}',
  boxName: '{{9.item_name1}}',
  giftId: '{{16.data.giftId}}',
  ordersUrl: 'https://docs.google.com/spreadsheets/d/{{1.sheet}}/edit',
  payerEmail: '{{6.payer.email}}',
  payerName: '{{12.data.fullName}}',
  paymentDate: '{{18.datePaiementFR}}',
  transactionId: '{{9.txn_id}}',
  validUntil: '{{11.dateValiditeFR}}',
};

const expressionsIn = (html: string): string[] =>
  [...new Set(html.match(/\{\{.*?\}\}/gu))].toSorted();

const placeholdersOf = (values: Readonly<Record<string, string>>): string[] =>
  [
    ...new Set(
      Object.values(values).flatMap(
        (value) => value.match(/\{\{.*?\}\}/gu) ?? []
      )
    ),
  ].toSorted();

describe.each([
  ['the buyer’s email', () => giftCardEmail(customer), customer],
  ['the restaurant’s notice', () => giftCardNoticeEmail(notice), notice],
] as const)('%s, rendered with Make expressions', (_name, render, values) => {
  test('keeps every expression byte for byte, and adds none', async () => {
    const { html, subject, text } = await render();

    expect(expressionsIn(html)).toStrictEqual(placeholdersOf(values));

    for (const expression of placeholdersOf(values)) {
      expect(html).toContain(expression);
      expect(text).toContain(expression);
    }

    for (const found of expressionsIn(`${html}${subject}`)) {
      expect(found).not.toMatch(/&(?:quot|amp|lt|gt|#x?[\da-f]+);/iu);
    }
  });

  test('has no brace an expression could be mistaken for', async () => {
    const { html } = await render();
    const outside = html.replaceAll(/\{\{.*?\}\}/gu, '');

    expect(outside).not.toContain('{{');
    expect(outside).not.toContain('}}');
  });
});

test('the buyer’s email keeps the subject Make has always sent', async () => {
  const email = await giftCardEmail(customer);

  expect(email.subject).toBe('Bon cadeau - Le Petit Saint Thomas');
  expect(email.text).toContain('Bonjour {{12.data.firstName}},');
  // The plain text writes headings in capitals.
  expect(email.text).toMatch(/comment l’utiliser \?/iu);
  expect(email.text).toContain('contact@lepetitsaintthomas.com');
});

test('the restaurant’s notice names the card and the box in its subject', async () => {
  const email = await giftCardNoticeEmail(notice);

  expect(email.subject).toBe(
    'Nouveau bon cadeau {{16.data.giftId}} — {{9.item_name1}}'
  );

  for (const line of [
    'Numéro du bon cadeau',
    'Type de coffret',
    'Montant',
    '{{17.montantFR}} €',
    'Acheteur',
    'Email de l’acheteur',
    'Date du paiement',
    'Valable jusqu’au',
    'Transaction PayPal',
  ]) {
    expect(email.text).toContain(line);
  }

  expect(email.html).toContain(
    'href="https://docs.google.com/spreadsheets/d/{{1.sheet}}/edit"'
  );
});

test('the restaurant’s notice drops unsafe action URLs and sanitizes subject newlines', async () => {
  const unsafeUrls = [
    ['javascript', 'alert(1)'].join(':'),
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'https://example.com/foo bar',
  ];

  const emails = await Promise.all(
    unsafeUrls.map((ordersUrl) =>
      giftCardNoticeEmail({
        amount: '0,00',
        boxName: 'Coffret\r\nBcc: evil@example.com',
        giftId: 'D01012026-1',
        ordersUrl,
        payerEmail: 'camille@example.com?cc=evil@example.com',
        payerName: 'Élodie L’Écuyer',
        paymentDate: '01/01/2026 à 12:00',
        transactionId: 'TX123',
        validUntil: '01 janvier 2027',
      })
    )
  );

  for (const email of emails) {
    expect(email.subject).not.toMatch(/\p{Cc}/u);
    expect(email.html).not.toContain('Ouvrir le tableau des commandes');
    expect(email.html).toContain(
      'href="mailto:camille@example.com%3Fcc=evil@example.com"'
    );
    expect(email.text).toContain('0,00 €');
    expect(email.text).toContain('Élodie L’Écuyer');
  }
});
