export const MAX_POLL_ATTEMPTS = 48;

/** Advance one unresolved poll and stop on the 48th attempt (about 12 seconds). */
export const advancePollAttempt = (previousAttempts: number) => {
  const attempts = previousAttempts + 1;

  return { attempts, reachedLimit: attempts >= MAX_POLL_ATTEMPTS };
};
