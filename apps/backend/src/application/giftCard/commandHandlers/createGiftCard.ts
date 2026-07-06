import { Dependencies } from '@infrastructure/di';

/**
 * Parses PayPal date format: "06:25:43 Dec 03, 2025 PST"
 * Returns a Date object in UTC
 */
function parsePayPalDate(dateString: string): Date {
  // Extract components from "06:25:43 Dec 03, 2025 PST"
  const regex = /(\d{2}):(\d{2}):(\d{2})\s+(\w{3})\s+(\d{2}),\s+(\d{4})\s+(\w+)/;
  const match = dateString.match(regex);

  if (!match) {
    throw new Error(`Invalid PayPal date format: ${dateString}`);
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
    throw new Error(`Invalid month: ${month}`);
  }

  // Create date in local timezone first
  const date = new Date(
    parseInt(year, 10),
    monthIndex,
    parseInt(day, 10),
    parseInt(hours, 10),
    parseInt(minutes, 10),
    parseInt(seconds, 10),
  );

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

  const offset = timezoneOffsets[timezone] ?? 0;
  date.setHours(date.getHours() + offset);

  return date;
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
  paymentDate: string; // PayPal format: "06:25:43 Dec 03, 2025 PST"
};

type CreateGiftCardOutput = {
  giftId: string;
};

export const buildCreateGiftCardHandler = ({
  giftCardRepository,
  logger,
}: Pick<Dependencies, 'giftCardRepository' | 'logger'>) => {
  return async (input: CreateGiftCardInput): Promise<CreateGiftCardOutput> => {
    const { firstName, lastName, paymentDate } = input;

    // Parse the PayPal date
    const parsedDate = parsePayPalDate(paymentDate);

    // Decode and capitalize names
    const cleanFirstName = decodeAndCapitalize(firstName);
    const cleanLastName = decodeAndCapitalize(lastName);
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
