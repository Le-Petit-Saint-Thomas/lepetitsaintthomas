// "Le Petit Saint Thomas - PayPal Gift Card": a gift card bought with PayPal
// on lepetitsaintthomas.com is issued by the API, recorded in the orders
// sheet, written from the Docs template and emailed to the buyer as a PDF.
//
// The numbers below are references to things that live in Make or in Google
// Drive, not secrets: the PayPal webhook, the connections (their tokens stay
// in Make), the keychain entry holding the API's gift-card key
// (GIFT_CARD_API_KEY, which stays in Make and on the server), the data
// structures, and the Drive files.
import { readFileSync } from 'node:fs';

import type { Scenario } from '../../compile.ts';
import {
  docsFromTemplate,
  driveGetFile,
  gmailSend,
  httpRequest,
  parseJson,
  paypalIpnHook,
  setVariable,
  sheetsAddRow,
} from '../../modules.ts';
import editor from './editor.json' with { type: 'json' };

/** The Make webhook PayPal's IPN posts to ("My paypal webhook"). */
const PAYPAL_WEBHOOK = 2_153_151;

/** Google (Sheets, Docs), as admin@lepetitsaintthomas.com. */
const GOOGLE_CONNECTION = 3_752_659;

/** Google Drive with restricted scopes, as admin@lepetitsaintthomas.com. */
const GOOGLE_DRIVE_CONNECTION = 3_790_177;

/** Gmail, as admin@lepetitsaintthomas.com. */
const GMAIL_CONNECTION = 3_752_565;

/** Keychain entry "LPST gift-card backend": the API's GIFT_CARD_API_KEY, sent as a header. */
const GIFT_CARD_KEYCHAIN = 258_933;

/** Data structure "Decoding Name DS": `{ firstName, lastName }`. */
const DECODE_NAME_BODY = 255_291;

/** Data structure "Gift Card DS": `{ firstName, lastName, paymentDate }`. */
const GIFT_CARD_BODY = 258_827;

/** Spreadsheet "Inventaire commande bon cadeau". */
const ORDERS_SPREADSHEET = '1uZRtJqmnCd8G22M651ro-DMmg4OxebwWLXVhVmD1sPU';

/** Document "bonCadeauTemplate". */
const CARD_TEMPLATE = '1LNFGwKROLyr7tO8UwhsYAPZRLiAP8jiHuRNAcQ0sW3I';

/** Folder "GenerationBonCadeau", where each card's document is created. */
const CARDS_FOLDER = '1zjVHLJBJ7mS7Nj6kmqg2mUt_YFWYyeAe';

const API = 'https://api.lepetitsaintthomas.com';

const EMAIL_FILE = 'email.html';
const email = readFileSync(new URL(EMAIL_FILE, import.meta.url), 'utf-8');

/** A year after the payment, in French: "25 novembre 2027". */
const validityInFrench = [
  '{{formatDate(addYears(6.paymentDate; 1); "DD")}}',
  '{{switch(formatDate(addYears(6.paymentDate; 1); "M"); 1; "janvier"; 2; "février"; 3; "mars"; 4; "avril"; 5; "mai"; 6; "juin"; 7; "juillet"; 8; "août"; 9; "septembre"; 10; "octobre"; 11; "novembre"; 12; "décembre")}}',
  '{{formatDate(addYears(6.paymentDate; 1); "YYYY")}}',
].join(' ');

export const giftCards: Scenario = {
  editor,
  files: { [EMAIL_FILE]: email },
  fixture: new URL('live.fixture.json', import.meta.url),
  // The module ids are Make's: later modules read earlier ones' output by id
  // (`{{16.data.giftId}}`), so a module keeps its id once Make has it.
  flow: [
    paypalIpnHook(6, { hook: PAYPAL_WEBHOOK, maxResults: 1 }),

    // PayPal's Latin-1 `%XX` names, decoded and capitalised, plus `fullName`.
    httpRequest(12, {
      allowRedirects: true,
      authentication: { type: 'none' },
      body: {
        firstName: '{{6.payer.firstName}}',
        lastName: '{{6.payer.lastName}}',
      },
      bodyDataStructure: DECODE_NAME_BODY,
      method: 'post',
      url: `${API}/make/decode-name`,
    }),

    // Issues the card. Not idempotent: a replayed run issues another card.
    httpRequest(16, {
      allowRedirects: false,
      authentication: { keychain: GIFT_CARD_KEYCHAIN, type: 'apiKey' },
      body: {
        firstName: '{{6.payer.firstName}}',
        lastName: '{{6.payer.lastName}}',
        // The IPN's raw text, trimmed around its payment date; the API reads
        // `payment_date` from what arrives (lpst-server's parsePayPalDate).
        paymentDate:
          '{{replace(replace(6.raw; "~.*payment_date.{4}"; emptystring); "~.{3}payment_status.*"; emptystring)}}',
      },
      bodyDataStructure: GIFT_CARD_BODY,
      method: 'post',
      timeout: 40,
      url: `${API}/gift-card`,
    }),

    setVariable(11, {
      name: 'dateValiditeFR',
      scope: 'roundtrip',
      value: validityInFrench,
    }),

    // The IPN's raw JSON, for the item bought (`item_name1`: the box's name).
    parseJson(9, { json: '{{6.raw}}' }),

    sheetsAddRow(14, {
      connection: GOOGLE_CONNECTION,
      sheet: 'commande',
      spreadsheet: ORDERS_SPREADSHEET,
      // ID, Nom, Prénom, Type de coffret, Montant, Date de transaction,
      // Date de validité, Utilisé, Carton papier réalisé.
      values: {
        A: '{{16.data.giftId}}',
        B: '{{12.data.lastName}}',
        C: '{{12.data.firstName}}',
        D: '{{9.item_name1}}',
        E: '{{6.gross}}',
        F: '{{formatDate(6.paymentDate; "DD [/] MM [/] YYYY")}}',
        G: '{{formatDate(addYears(6.paymentDate; 1); "DD [/] MM [/] YYYY")}}',
        H: 'Non',
        I: 'Non',
      },
    }),

    docsFromTemplate(7, {
      connection: GOOGLE_CONNECTION,
      folder: CARDS_FOLDER,
      name: '{{16.data.giftId}}.{{12.data.fullName}}',
      template: CARD_TEMPLATE,
      values: {
        date_validite: '{{11.dateValiditeFR}}',
        nom_client: '{{12.data.fullName}}',
        numero_bon_cadeau: '{{16.data.giftId}}',
        type_coffret: '{{9.item_name1}}',
      },
    }),

    driveGetFile(10, {
      connection: GOOGLE_DRIVE_CONNECTION,
      documentsAs: 'application/pdf',
      file: '{{7.id}}',
    }),

    gmailSend(8, {
      attachments: [{ data: '{{10.data}}', filename: '{{10.name}}' }],
      connection: GMAIL_CONNECTION,
      from: '"Le Petit St Thomas" <contact@lepetitsaintthomas.com>',
      html: email,
      subject: 'Bon cadeau - Le Petit Saint Thomas',
      to: ['{{6.payer.email}}'],
    }),
  ],
  id: 3_762_815,
  metadata: {
    designer: { orphans: [] },
    // Runs as soon as PayPal's notification arrives.
    instant: true,
    scenario: {
      autoCommit: true,
      autoCommitTriggerLast: true,
      confidential: false,
      dataloss: false,
      // Incomplete executions are not stored.
      dlq: false,
      freshVariables: false,
      // Consecutive failed runs before Make deactivates the scenario.
      maxErrors: 3,
      roundtrips: 1,
      sequential: false,
      slots: null,
    },
    version: 1,
  },
  name: 'Le Petit Saint Thomas - PayPal Gift Card',
  scheduling: { maximum_runs_per_minute: 10, type: 'immediately' },
};
