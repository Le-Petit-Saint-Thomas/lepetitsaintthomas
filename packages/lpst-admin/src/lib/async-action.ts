/** Release pending UI state even if an action or its error handler throws. */
export const runSettledAction = async (
  action: () => Promise<void>,
  onSettled: () => void | Promise<void>
) => {
  try {
    await action();
  } finally {
    await onSettled();
  }
};
