const containsControl = (value: string): boolean =>
  Array.from(value).some((character) => {
    const code = character.codePointAt(0) ?? 0;

    return code < 32 || code === 127;
  });

/**
 * The storage key a stored menu URL points at, or `undefined` when the URL
 * is not one of this server's: only such a key may be deleted. The key is
 * decoded exactly once, so a literal `%20` in a key survives.
 */
export const objectKeyFromUrl = (url: string, publicBaseUrl: string): string | undefined => {
  try {
    // URL normalizes dot segments and backslashes: the original spelling is
    // refused before it could become the key of a different object.
    if (url !== url.trim() || url.includes('\\') || containsControl(url)) {
      return undefined;
    }

    const rawPath = /^https:\/\/[^/?#]+(?<path>[^?#]*)/iu.exec(url)?.groups?.['path'];

    if (
      rawPath === undefined ||
      rawPath === '' ||
      /(?:^|\/)(?:\.|%2e){1,2}(?:\/|$)/iu.test(rawPath)
    ) {
      return undefined;
    }

    const parsed = new URL(url);
    const base = new URL(publicBaseUrl);

    if (
      parsed.protocol !== 'https:' ||
      parsed.username !== '' ||
      parsed.password !== '' ||
      base.protocol !== 'https:' ||
      parsed.origin !== base.origin
    ) {
      return undefined;
    }

    const prefix = `${base.pathname.replace(/\/+$/u, '')}/`;

    if (!parsed.pathname.startsWith(prefix)) {
      return undefined;
    }

    return decodeURIComponent(parsed.pathname.slice(prefix.length)) || undefined;
  } catch {
    return undefined;
  }
};

/** A key this server may serve publicly: a PDF under `menus/`, spelled plainly. */
export const isMenuKey = (key: string): boolean =>
  key.startsWith('menus/') &&
  key.endsWith('.pdf') &&
  new TextEncoder().encode(key).byteLength <= 1024 &&
  !containsControl(key) &&
  !key.includes('\\') &&
  key.split('/').every((segment) => segment !== '' && segment !== '.' && segment !== '..');

/** A single `bytes=from-to` range with at least one bound, in order. */
export const isByteRange = (range: string): boolean => {
  const match = /^bytes=(?<from>\d*)-(?<to>\d*)$/u.exec(range);
  const from = match?.groups?.['from'] ?? '';
  const to = match?.groups?.['to'] ?? '';

  if (!match || (from === '' && to === '')) {
    return false;
  }

  if ([from, to].some((value) => value !== '' && !Number.isSafeInteger(Number(value)))) {
    return false;
  }

  if (from === '') {
    return Number(to) > 0;
  }

  return to === '' || Number(from) <= Number(to);
};
