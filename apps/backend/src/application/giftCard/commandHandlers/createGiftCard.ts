import { Dependencies } from '@infrastructure/di';
import { z } from 'zod';
import { ValidationException } from '@application/exceptions';

/**
 * Parses PayPal date format: "06:25:43 Dec 03, 2025 PST"
 * Returns a Date object in UTC
 */
function parsePayPalDate(value: string): Date | undefined {
  let dateString = value.trim();
  // Live Make module 16 currently passes a leading newline + the entire IPN
  // JSON object. Extract only its date field; never search arbitrary raw text.
  if (dateString.startsWith('{')) {
    try {
      const ipn: unknown = JSON.parse(dateString);
      if (!ipn || typeof ipn !== 'object' || Array.isArray(ipn)) return undefined;
      const paymentDate = (ipn as Record<string, unknown>).payment_date;
      if (typeof paymentDate !== 'string') return undefined;
      dateString = paymentDate.trim();
    } catch {
      return undefined;
    }
  }
  const regex = /^(\d{2}):(\d{2}):(\d{2}) ([A-Za-z]{3}) (\d{2}), (\d{4}) ([A-Z]{3})$/;
  const match = dateString.match(regex);

  if (!match) {
    return undefined;
  }

  const [, hours, minutes, seconds, month, day, year, timezone] = match;

  const monthMap: Record<string, number> = {
    Jan: 0,
    Feb: 1,
    Mar: 2,
    Apr: 3,
    May: 4,
    Jun: 5,
    Jul: 6,
    Aug: 7,
    Sep: 8,
    Oct: 9,
    Nov: 10,
    Dec: 11,
  };

  const monthIndex = monthMap[month];
  if (monthIndex === undefined) {
    return undefined;
  }

  // Adjust for timezone (PST = UTC-8, PDT = UTC-7)
  const timezoneOffsets: Record<string, number> = {
    PST: 8,
    PDT: 7,
    MST: 7,
    MDT: 6,
    CST: 6,
    CDT: 5,
    EST: 5,
    EDT: 4,
    UTC: 0,
    GMT: 0,
  };

  const offset = timezoneOffsets[timezone];
  const y = Number(year);
  const d = Number(day);
  const h = Number(hours);
  const m = Number(minutes);
  const s = Number(seconds);
  if (offset === undefined || y < 1000 || h > 23 || m > 59 || s > 59) return undefined;
  const civilDate = new Date(Date.UTC(y, monthIndex, d, h, m, s));
  if (
    civilDate.getUTCFullYear() !== y ||
    civilDate.getUTCMonth() !== monthIndex ||
    civilDate.getUTCDate() !== d
  )
    return undefined;
  return new Date(civilDate.getTime() + offset * 60 * 60 * 1000);
}

/**
 * Generates a gift ID in format: D05122025-1
 * D = Digital, followed by date (DDMMYYYY), then daily sequence
 */
function generateGiftId(date: Date, sequence: number): string {
  const day = String(date.getUTCDate()).padStart(2, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const year = date.getUTCFullYear();

  return `D${day}${month}${year}-${sequence}`;
}

/**
 * Decodes Latin-1 URL-encoded characters and capitalizes the first letter
 */
function decodeAndCapitalize(str: string): string {
  if (!str) return '';

  const decoded = str.replace(/%([0-9A-Fa-f]{2})/g, (_match, hex) => {
    return String.fromCharCode(parseInt(hex, 16));
  });

  return decoded.charAt(0).toUpperCase() + decoded.slice(1).toLowerCase();
}

type CreateGiftCardInput = {
  firstName: string;
  lastName: string;
  paymentDate: string; // Plain PayPal date or legacy Make JSON containing payment_date.
};

type CreateGiftCardOutput = {
  giftId: string;
};

const nameSchema = z
  .string()
  .trim()
  .min(1)
  .max(768) // A Latin-1 %XX name can be three times its decoded length.
  .transform(decodeAndCapitalize)
  .pipe(z.string().max(256))
  .refine(
    (name) =>
      name.trim().length > 0 &&
      !Array.from(name).some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127),
    { message: 'Invalid customer name' },
  );

const inputSchema = z
  .object({
    firstName: nameSchema,
    lastName: nameSchema,
    // 64 KiB comfortably accommodates the observed IPN and bounds JSON parsing.
    paymentDate: z
      .string()
      .max(65536)
      .transform((value, context) => {
        const date = parsePayPalDate(value);
        if (!date) {
          context.addIssue({ code: z.ZodIssueCode.custom, message: 'Invalid PayPal payment date' });
          return z.NEVER;
        }
        return date;
      }),
  })
  .refine(
    ({ firstName, lastName }) => Array.from(`${firstName} ${lastName}`.trim()).length <= 255,
    { path: ['firstName'], message: 'Customer name exceeds the database limit' },
  );

export const buildCreateGiftCardHandler = ({
  giftCardRepository,
  logger,
}: Pick<Dependencies, 'giftCardRepository' | 'logger'>) => {
  return async (input: CreateGiftCardInput): Promise<CreateGiftCardOutput> => {
    const validated = inputSchema.safeParse(input);
    if (!validated.success) throw new ValidationException(validated.error.issues);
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
        giftId,
        paymentDate: parsedDate,
        customerName,
        dailySequence: newSequence,
      },
    });

    logger.info({
      message: 'Gift card created successfully',
      giftId,
      customerName,
    });

    return { giftId };
  };
};
