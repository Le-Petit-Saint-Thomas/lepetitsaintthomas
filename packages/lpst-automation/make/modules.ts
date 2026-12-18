// Builders for the Make modules the scenarios use. Each one takes what the
// module does (a URL, a body, a connection) and answers the node Make's
// blueprint holds, without the editor's metadata: `compile` adds that from
// the scenario's `editor.json`.
//
// The values the builders fill in by themselves are the ones Make's editor
// wrote when the modules were set up; a scenario that needs another passes
// it, and the builder grows an option.
import type { BlueprintNode, JSONValue } from '@makehq/sdk';
import { Record } from 'effect';

/** A module as a scenario states it: everything but the editor's metadata. */
export type Module = Omit<BlueprintNode, 'metadata'> & {
  readonly mapper: Record<string, JSONValue>;
  readonly parameters: Record<string, JSONValue>;
};

/**
 * Make addresses a Google Drive file or folder picked in the editor by a
 * path: a slash, then its id (or the expression that answers the id).
 */
const drivePath = (id: string): string => `/${id}`;

/** PayPal's instant payment notifications, through a webhook Make hosts. */
export const paypalIpnHook = (
  id: number,
  options: {
    /** The Make webhook PayPal posts to (Make → Webhooks). */
    readonly hook: number;
    /** Notifications taken per run. */
    readonly maxResults: number;
  }
): Module => ({
  id,
  mapper: {},
  module: 'paypal:HookNewNotification',
  parameters: { hook: options.hook, maxResults: options.maxResults },
  version: 1,
});

export type HttpAuthentication =
  | { readonly type: 'none' }
  | {
      readonly type: 'apiKey';
      /** The Make keychain entry that holds the key: the key never leaves Make. */
      readonly keychain: number;
    };

const httpParameters = (
  authentication: HttpAuthentication
): Record<string, JSONValue> =>
  authentication.type === 'apiKey'
    ? {
        apiKeyKeychain: authentication.keychain,
        authenticationType: 'apiKey',
        tlsType: '',
      }
    : { authenticationType: 'noAuth', proxyKeychain: '', tlsType: '' };

/** An HTTP call with a JSON body described by a Make data structure. */
export const httpRequest = (
  id: number,
  options: {
    readonly allowRedirects: boolean;
    readonly authentication: HttpAuthentication;
    /** The body's fields: Make expressions, by field name. */
    readonly body: Readonly<Record<string, string>>;
    /** The Make data structure describing the body (Make → Data structures). */
    readonly bodyDataStructure: number;
    readonly method: 'delete' | 'get' | 'patch' | 'post' | 'put';
    /** Seconds; Make's own default when left out. */
    readonly timeout?: number;
    readonly url: string;
  }
): Module => {
  const mapper = {
    allowRedirects: options.allowRedirects,
    bodyDataStructure: options.bodyDataStructure,
    contentType: 'json',
    dataStructureBodyContent: { ...options.body },
    inputMethod: 'dataStructure',
    method: options.method,
    parseResponse: true,
    requestCompressedContent: true,
    shareCookies: false,
    stopOnHttpError: true,
    url: options.url,
  };

  return {
    id,
    // Make's editor stores the timeout as text.
    mapper:
      options.timeout === undefined
        ? mapper
        : { ...mapper, timeout: String(options.timeout) },
    module: 'http:MakeRequest',
    parameters: httpParameters(options.authentication),
    version: 4,
  };
};

/** Sets a variable later modules read as `{{<id>.<name>}}`. */
export const setVariable = (
  id: number,
  options: {
    readonly name: string;
    /** `roundtrip`: one cycle; `execution`: the whole run. */
    readonly scope: 'execution' | 'roundtrip';
    readonly value: string;
  }
): Module => ({
  id,
  mapper: { name: options.name, scope: options.scope, value: options.value },
  module: 'util:SetVariable2',
  parameters: {},
  version: 1,
});

/** Parses a JSON string; without a data structure, Make infers the shape. */
export const parseJson = (
  id: number,
  options: {
    /** A Make data structure describing the JSON, if any. */
    readonly dataStructure?: number;
    readonly json: string;
  }
): Module => ({
  id,
  mapper: { json: options.json },
  module: 'json:ParseJSON',
  parameters: { type: options.dataStructure ?? '' },
  version: 1,
});

const COLUMNS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

type Column =
  | 'A'
  | 'B'
  | 'C'
  | 'D'
  | 'E'
  | 'F'
  | 'G'
  | 'H'
  | 'I'
  | 'J'
  | 'K'
  | 'L'
  | 'M'
  | 'N'
  | 'O'
  | 'P'
  | 'Q'
  | 'R'
  | 'S'
  | 'T'
  | 'U'
  | 'V'
  | 'W'
  | 'X'
  | 'Y'
  | 'Z';

const sheetRowValues = (values: Readonly<Partial<Record<Column, string>>>) => {
  const entries: [string, string][] = [];

  for (const [column, cell] of Object.entries(values)) {
    if (cell !== undefined) {
      entries.push([String(COLUMNS.indexOf(column)), cell]);
    }
  }

  return Record.fromEntries(entries);
};

/** Appends a row to a Google Sheets sheet with a header row. */
export const sheetsAddRow = (
  id: number,
  options: {
    /** The Make connection to Google (Make → Connections). */
    readonly connection: number;
    /** The sheet's name (its tab). */
    readonly sheet: string;
    /** The spreadsheet's Drive file id. */
    readonly spreadsheet: string;
    /** The row's cells by column letter (A to Z): Make expressions or plain text. */
    readonly values: Readonly<Partial<Record<Column, string>>>;
  }
): Module => ({
  id,
  mapper: {
    from: 'drive',
    includesHeaders: true,
    insertDataOption: 'INSERT_ROWS',
    insertUnformatted: false,
    mode: 'select',
    sheetId: options.sheet,
    spreadsheetId: drivePath(options.spreadsheet),
    valueInputOption: 'USER_ENTERED',
    // Make numbers the columns from 0.
    values: sheetRowValues(options.values),
  },
  module: 'google-sheets:addRow',
  parameters: { __IMTCONN__: options.connection },
  version: 2,
});

/** Copies a Google Docs template into a folder, filling its `{{tags}}`. */
export const docsFromTemplate = (
  id: number,
  options: {
    /** The Make connection to Google (Make → Connections). */
    readonly connection: number;
    /** The Drive folder the new document goes in. */
    readonly folder: string;
    /** The new document's title. */
    readonly name: string;
    /** The template's Drive file id. */
    readonly template: string;
    /** The template's tags and what replaces them. */
    readonly values: Readonly<Record<string, string>>;
  }
): Module => ({
  id,
  mapper: {
    destination: 'drive',
    document: drivePath(options.template),
    folderId: drivePath(options.folder),
    from: 'drive',
    name: options.name,
    requests: { ...options.values },
    select: 'dropdown',
  },
  module: 'google-docs:createADocumentFromTemplate',
  parameters: { __IMTCONN__: options.connection },
  version: 1,
});

/** Downloads a Drive file, Google Docs files converted to `documentsAs`. */
export const driveGetFile = (
  id: number,
  options: {
    /** The Make connection to Google Drive (Make → Connections). */
    readonly connection: number;
    readonly documentsAs: 'application/pdf';
    /** The file's id, usually an expression such as `{{7.id}}`. */
    readonly file: string;
  }
): Module => ({
  id,
  mapper: {
    file: drivePath(options.file),
    formatDocuments: options.documentsAs,
    formatDrawings: 'image/jpeg',
    formatPresentations:
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    formatSpreadsheets:
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    select: 'map',
  },
  module: 'google-drive:getAFile',
  parameters: { __IMTCONN__: options.connection },
  version: 4,
});

/** Sends an HTML email from Gmail. */
export const gmailSend = (
  id: number,
  options: {
    readonly attachments: readonly {
      readonly data: string;
      readonly filename: string;
    }[];
    /** The Make connection to Gmail (Make → Connections). */
    readonly connection: number;
    /** One of the Gmail account's own addresses or aliases. */
    readonly from: string;
    readonly html: string;
    readonly subject: string;
    readonly to: readonly string[];
  }
): Module => ({
  id,
  mapper: {
    attachments: options.attachments.map(({ data, filename }) => ({
      data,
      filename,
    })),
    bodyType: 'rawHtml',
    content: options.html,
    from: options.from,
    subject: options.subject,
    to: [...options.to],
  },
  module: 'google-email:sendAnEmail',
  parameters: { __IMTCONN__: options.connection },
  version: 4,
});
