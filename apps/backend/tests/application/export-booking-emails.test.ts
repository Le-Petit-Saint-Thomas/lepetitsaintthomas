import { buildExportBookingEmailsHandler } from '@application/booking/queryHandlers/export-booking-emails';
import type { IBookingRepository } from '@application/interfaces/i-booking-repository';
import { describe, expect, it } from '@jest/globals';

interface Contact {
  email: string;
  firstName: string;
  lastName: string;
}

const unused = (): never => {
  throw new Error('Unexpected repository operation');
};

const exportContacts = (contacts: Contact[]) => {
  // Only the database boundary is substituted; the actual export handler runs.
  const bookingRepository: IBookingRepository = {
    create: unused,
    getById: unused,
    list: unused,
    listAllEmails: () => Promise.resolve(contacts),
  };
  return buildExportBookingEmailsHandler({ bookingRepository })();
};

// A test-only CSV reader, independent of the serializer and formula detection.
// It decodes quoted fields before checking literal cells and record boundaries.
const readCsv = (csv: string): string[][] => {
  const records: string[][] = [];
  let record: string[] = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < csv.length; index += 1) {
    const character = csv[index];
    if (character === '"') {
      if (quoted && csv[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (!quoted && character === ',') {
      record.push(cell);
      cell = '';
    } else if (!quoted && (character === '\r' || character === '\n')) {
      record.push(cell);
      records.push(record);
      record = [];
      cell = '';
      if (character === '\r' && csv[index + 1] === '\n') {
        index += 1;
      }
    } else {
      cell += character;
    }
  }
  expect(quoted).toBe(false);
  record.push(cell);
  records.push(record);
  return records;
};

const HEADER = ['email', 'firstName', 'lastName'];

describe('booking email CSV export', () => {
  // Removing CSV quoting must fail even when a name contains no formula.
  it('keeps the Brevo header and harmless contact values', async () => {
    const csv = await exportContacts([
      { email: 'amelie@example.com', firstName: 'Amélie', lastName: "O'Connor" },
      { email: 'jean+tag@example.com', firstName: ' Jean ', lastName: 'Martin-Dupont' },
      { email: 'empty@example.com', firstName: '', lastName: '' },
    ]);

    expect(csv).toBe(
      'email,firstName,lastName\n' +
        '"amelie@example.com","Amélie","O\'Connor"\n' +
        '"jean+tag@example.com"," Jean ","Martin-Dupont"\n' +
        '"empty@example.com","",""'
    );
    expect(readCsv(csv)).toStrictEqual([
      HEADER,
      ['amelie@example.com', 'Amélie', "O'Connor"],
      ['jean+tag@example.com', ' Jean ', 'Martin-Dupont'],
      ['empty@example.com', '', ''],
    ]);
  });

  // Removing apostrophe neutralization, a trigger, or leading-character
  // detection must fail. Literal expectations are not derived by the helper.
  it.each([
    ['equals', '=1+1', "'=1+1"],
    ['plus', '+1', "'+1"],
    ['minus', '-1', "'-1"],
    ['at', '@SUM(1)', "'@SUM(1)"],
    ['full-width equals', '＝1+1', "'＝1+1"],
    ['full-width plus', '＋1', "'＋1"],
    ['full-width minus', '－1', "'－1"],
    ['full-width at', '＠SUM(1)', "'＠SUM(1)"],
    ['leading spaces', '  =1+1', "'  =1+1"],
    ['leading tab', '\t+1', "'\t+1"],
    ['leading CR', '\r-1', "'\r-1"],
    ['leading LF', '\n@SUM(1)', "'\n@SUM(1)"],
    ['leading mixed controls', ' \t\r\n＝1+1', "' \t\r\n＝1+1"],
    ['leading NUL', '\u0000=1+1', "'\u0000=1+1"],
    ['leading vertical tab', '\u000B＋1', "'\u000B＋1"],
    ['leading form feed', '\u000C－1', "'\u000C－1"],
    ['leading DEL', '\u007F＠SUM(1)', "'\u007F＠SUM(1)"],
    ['leading C1 control', '\u0085=1+1', "'\u0085=1+1"],
    ['leading non-breaking space', '\u00A0=1+1', "'\u00A0=1+1"],
    ['leading Unicode space', '\u2003+1', "'\u2003+1"],
    ['leading BOM', '\uFEFF＠SUM(1)', "'\uFEFF＠SUM(1)"],
    ['tab-prefixed text', '\tAlice', "'\tAlice"],
    ['CR-prefixed text', '\rAlice', "'\rAlice"],
    ['LF-prefixed text', '\nAlice', "'\nAlice"],
  ])('exports %s as text in every column', async (_label, input, expected) => {
    const csv = await exportContacts([{ email: input, firstName: input, lastName: input }]);

    expect(readCsv(csv)).toStrictEqual([HEADER, [expected, expected, expected]]);
  });

  // Stripping punctuation, failing to double quotes, or failing to contain
  // injected delimiters/line endings must change these literal cells/records.
  it('preserves commas, quotes and CR/LF inside cells without adding rows or columns', async () => {
    const csv = await exportContacts([
      {
        email: 'quoted,"mail"@example.com',
        firstName: 'Alice,=1+1',
        lastName: 'Doe"\r\n=1+1',
      },
      { email: 'second@example.com', firstName: '=1+1,"x"\n@SUM(1)', lastName: 'A\rB\nC' },
    ]);

    expect(csv).toBe(
      'email,firstName,lastName\n' +
        '"quoted,""mail""@example.com","Alice,=1+1","Doe""\r\n=1+1"\n' +
        '"second@example.com","\'=1+1,""x""\n@SUM(1)","A\rB\nC"'
    );
    expect(readCsv(csv)).toStrictEqual([
      HEADER,
      ['quoted,"mail"@example.com', 'Alice,=1+1', 'Doe"\r\n=1+1'],
      ['second@example.com', '\'=1+1,"x"\n@SUM(1)', 'A\rB\nC'],
    ]);
  });

  it('exports just the header when there are no contacts', async () => {
    await expect(exportContacts([])).resolves.toBe('email,firstName,lastName');
  });
});
