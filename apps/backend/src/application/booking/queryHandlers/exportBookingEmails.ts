import { Dependencies } from '@infrastructure/di';

const toCsvCell = (value: string): string => {
  // Detect formulas beyond leading whitespace/controls, including full-width
  // triggers. Leading tabs and line endings also require text neutralization.
  // eslint-disable-next-line no-control-regex
  const unsafeStart = /^[\s\u0000-\u001f\u007f-\u009f]*[=+\-@＝＋－＠\t\r\n]/u;
  const text = unsafeStart.test(value) ? `'${value}` : value;

  return `"${text.replace(/"/g, '""')}"`;
};

export const buildExportBookingEmailsHandler = ({
  bookingRepository,
}: Pick<Dependencies, 'bookingRepository'>) => {
  return async function exportBookingEmailsQuery() {
    const contacts = await bookingRepository.listAllEmails();

    const header = 'email,firstName,lastName';
    const rows = contacts.map(({ email, firstName, lastName }) =>
      [email, firstName, lastName].map(toCsvCell).join(','),
    );

    return [header, ...rows].join('\n');
  };
};
