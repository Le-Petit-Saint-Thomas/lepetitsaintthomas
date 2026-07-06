import { Dependencies } from '@infrastructure/di';

export const buildExportBookingEmailsHandler = ({
  bookingRepository,
}: Pick<Dependencies, 'bookingRepository'>) => {
  return async function exportBookingEmailsQuery() {
    const contacts = await bookingRepository.listAllEmails();

    const header = 'email,firstName,lastName';
    const rows = contacts.map(
      ({ email, firstName, lastName }) =>
        `${email},${firstName.replace(/,/g, '')},${lastName.replace(/,/g, '')}`,
    );

    return [header, ...rows].join('\n');
  };
};
