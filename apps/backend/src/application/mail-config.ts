export const requireReservationEmail = (): string => {
  const address = process.env.LPST_RESERVATION_EMAIL;
  if (!address) {
    throw new Error('Missing LPST_RESERVATION_EMAIL');
  }
  return address;
};
