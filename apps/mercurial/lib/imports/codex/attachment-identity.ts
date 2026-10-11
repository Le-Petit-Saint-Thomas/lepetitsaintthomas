const prefix = 'gmail-part:';

// Gmail documents partId as immutable. attachment_id is only a fresh download locator.
// An empty part ID is valid for the root MIME part; the prefix keeps its key nonempty.
export function codexMimePartIdentity(partId: unknown): string | null {
  return typeof partId === 'string' && partId.length <= 200 && !/[\x00-\x1f\x7f]/.test(partId)
    ? `${prefix}${partId}` : null;
}

export const isCodexMimePartIdentity = (id: unknown): id is string =>
  typeof id === 'string' && id.startsWith(prefix) && codexMimePartIdentity(id.slice(prefix.length)) === id;

export const isLegacyCodexLocator = (id: string): boolean =>
  !id.startsWith(prefix) && !id.startsWith('unsupported-');
