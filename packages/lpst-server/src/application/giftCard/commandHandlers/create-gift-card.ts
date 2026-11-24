import { ValidationError } from '@application/exceptions/validation';
import type { Dependencies } from '@infrastructure/di';
import { z } from 'zod';

/**
 * Parses PayPal date format: "06:25:43 Dec 03, 2025 PST"
 * Returns a Date object in UTC
 */
const parsePayPalDate = (value: string): Date | undefined => {
  let dateString = value.trim();
  // Live Make module 16 currently passes a leading newline + the entire IPN
  // JSON object. Extract only its date field; never search arbitrary raw text.
  if (dateString.startsWith('{')) {
    try {
      const ipn = z.object({ payment_date: z.string() }).safeParse(JSON.parse(dateString));
      if (!ipn.success) {
        return undefined;
      }
      dateString = ipn.data.payment_date.trim();
    } catch {
      return undefined;
    }
  }
  const regex =
    /^(?<hours>\d{2}):(?<minutes>\d{2}):(?<seconds>\d{2}) (?<month>[A-Za-z]{3}) (?<day>\d{2}), (?<year>\d{4}) (?<timezone>[A-Z]{3})$/u;
  const match = dateString.match(regex);
  if (!match) {
    return undefined;
  }
  const [, hours, minutes, seconds, month, day, year, timezone] = match;
  const monthMap = new Map([
    ['Apr', 3],
    ['Aug', 7],
    ['Dec', 11],
    ['Feb', 1],
    ['Jan', 0],
    ['Jul', 6],
    ['Jun', 5],
    ['Mar', 2],
    ['May', 4],
    ['Nov', 10],
    ['Oct', 9],
    ['Sep', 8],
  ]);
  const monthIndex = monthMap.get(month);
  if (monthIndex === undefined) {
    return undefined;
  }
  // Adjust for timezone (PST = UTC-8, PDT = UTC-7)
  const timezoneOffsets = new Map([
    ['CDT', 5],
    ['CST', 6],
    ['EDT', 4],
    ['EST', 5],
    ['GMT', 0],
    ['MDT', 6],
    ['MST', 7],
    ['PDT', 7],
    ['PST', 8],
    ['UTC', 0],
  ]);
  const offset = timezoneOffsets.get(timezone);
  const y = Number(year);
  const d = Number(day);
  const h = Number(hours);
  const m = Number(minutes);
  const s = Number(seconds);
  if (offset === undefined || y < 1000 || h > 23 || m > 59 || s > 59) {
    return undefined;
  }
  const civilDate = new Date(Date.UTC(y, monthIndex, d, h, m, s));
  if (
    civilDate.getUTCFullYear() !== y ||
    civilDate.getUTCMonth() !== monthIndex ||
    civilDate.getUTCDate() !== d
  ) {
    return undefined;
  }
  return new Date(civilDate.getTime() + offset * 60 * 60 * 1000);
};

/**
 * Generates a gift ID in format: D05122025-1
 * D = Digital, followed by date (DDMMYYYY), then daily sequence
 */
const generateGiftId = (date: Date, sequence: number): string => {
  const day = String(date.getUTCDate()).padStart(2, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const year = date.getUTCFullYear();
  return `D${day}${month}${year}-${sequence}`;
};

/**
 * Decodes Latin-1 URL-encoded characters and capitalizes the first letter
 */
const decodeAndCapitalize = (str: string): string => {
  if (!str) {
    return '';
  }
  const decoded = str.replaceAll(/%(?<hex>[0-9A-Fa-f]{2})/gu, (_match, hex) =>
    String.fromCodePoint(Number.parseInt(hex, 16))
  );
  return decoded.charAt(0).toUpperCase() + decoded.slice(1).toLowerCase();
};

interface CreateGiftCardInput {
  firstName: string;
  lastName: string;
  // Plain PayPal date or legacy Make JSON containing payment_date.
  paymentDate: string;
}

interface CreateGiftCardOutput {
  giftId: string;
}

const nameSchema = z
  .string()
  .trim()
  .min(1)
  // A Latin-1 %XX name can be three times its decoded length.
  .max(768)
  .transform(decodeAndCapitalize)
  .pipe(z.string().max(256))
  .refine(
    (name) =>
      name.trim().length > 0 &&
      ![...name].some((character) => {
        const code = character.codePointAt(0) ?? 0;
        return code < 32 || code === 127;
      }),
    { message: 'Invalid customer name' }
  );

const inputSchema = z
  .object({
    firstName: nameSchema,
    lastName: nameSchema,
    // 64 KiB comfortably accommodates the observed IPN and bounds JSON parsing.
    paymentDate: z
      .string()
      .max(65_536)
      .transform((value, context) => {
        const date = parsePayPalDate(value);
        if (!date) {
          context.addIssue({ code: z.ZodIssueCode.custom, message: 'Invalid PayPal payment date' });
          return z.NEVER;
        }
        return date;
      }),
  })
  .refine(({ firstName, lastName }) => [...`${firstName} ${lastName}`.trim()].length <= 255, {
    message: 'Customer name exceeds the database limit',
    path: ['firstName'],
  });

export const buildCreateGiftCardHandler =
  ({ giftCardRepository, logger }: Pick<Dependencies, 'giftCardRepository' | 'logger'>) =>
  async (input: CreateGiftCardInput): Promise<CreateGiftCardOutput> => {
    const validated = inputSchema.safeParse(input);
    if (!validated.success) {
      throw new ValidationError(validated.error.issues);
    }
    const {
      firstName: cleanFirstName,
      lastName: cleanLastName,
      paymentDate: parsedDate,
    } = validated.data;
    const customerName = `${cleanFirstName} ${cleanLastName}`.trim();

    // Get the last sequence number for this date
    const lastSequence = await giftCardRepository.getLastSequenceForDate({ date: parsedDate });
    const newSequence = lastSequence + 1;

    // Generate the gift ID
    const giftId = generateGiftId(parsedDate, newSequence);

    // Create the gift card record
    await giftCardRepository.create({
      giftCard: {
        customerName,
        dailySequence: newSequence,
        giftId,
        paymentDate: parsedDate,
      },
    });

    logger.info({
      customerName,
      giftId,
      message: 'Gift card created successfully',
    });

    return { giftId };
  };
