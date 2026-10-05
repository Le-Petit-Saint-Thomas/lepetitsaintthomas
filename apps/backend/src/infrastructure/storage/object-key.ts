interface StorageOrigins {
  publicBaseUrl?: string;
  legacyS3Bucket?: string;
}

const containsControl = (value: string): boolean =>
  [...value].some((character) => {
    const code = character.codePointAt(0) ?? 0;
    return code < 32 || code === 127;
  });

const publicPrefix = (parsed: URL, publicBaseUrl?: string): string | undefined => {
  if (!publicBaseUrl) {
    return undefined;
  }
  const base = new URL(publicBaseUrl);
  if (
    base.protocol !== 'https:' ||
    base.username ||
    base.password ||
    base.search ||
    base.hash ||
    parsed.origin !== base.origin
  ) {
    return undefined;
  }
  return `${base.pathname.replace(/\/+$/u, '')}/`;
};

const legacyPrefix = (parsed: URL, legacyS3Bucket?: string): string | undefined => {
  if (!legacyS3Bucket || parsed.port) {
    return undefined;
  }
  const bucketPrefix = `${legacyS3Bucket}.`;
  const serviceHost = parsed.hostname.slice(bucketPrefix.length);
  return parsed.hostname.startsWith(bucketPrefix) &&
    (serviceHost === 's3.amazonaws.com' ||
      /^s3[.-][a-z]{2}(?:-[a-z]+)+-\d\.amazonaws\.com$/u.test(serviceHost))
    ? '/'
    : undefined;
};

export const getObjectKeyFromUrl = (
  url: string,
  { publicBaseUrl, legacyS3Bucket }: StorageOrigins
): string | undefined => {
  try {
    // URL normalizes dot segments and backslashes; reject the original spelling
    // before it could become the key of a different stored object.
    if (url !== url.trim() || url.includes('\\') || containsControl(url)) {
      return undefined;
    }
    const rawPath = url.match(/^https:\/\/[^/?#]+(?<path>[^?#]*)/iu)?.groups?.path;
    if (!rawPath || /(?:^|\/)(?:\.|%2e){1,2}(?:\/|$)/iu.test(rawPath)) {
      return undefined;
    }
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
      return undefined;
    }
    const prefix = publicPrefix(parsed, publicBaseUrl) ?? legacyPrefix(parsed, legacyS3Bucket);
    if (!prefix || !parsed.pathname.startsWith(prefix)) {
      return undefined;
    }
    const key = decodeURIComponent(parsed.pathname.slice(prefix.length));
    return key || undefined;
  } catch {
    return undefined;
  }
};
