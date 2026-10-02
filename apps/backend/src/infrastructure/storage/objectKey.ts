export const getObjectKeyFromUrl = (
  url: string,
  { publicBaseUrl, legacyS3Bucket }: { publicBaseUrl?: string; legacyS3Bucket?: string },
): string | undefined => {
  try {
    // URL normalizes dot segments and backslashes; reject them before they can
    // turn a stored URL into the key of a different object.
    if (
      url !== url.trim() ||
      url.includes('\\') ||
      [...url].some((character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127)
    ) {
      return undefined;
    }
    const rawPath = url.match(/^https:\/\/[^/?#]+([^?#]*)/i)?.[1];
    if (!rawPath || /(^|\/)(?:\.|%2e){1,2}(\/|$)/i.test(rawPath)) return undefined;

    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return undefined;

    let prefix: string | undefined;
    if (publicBaseUrl) {
      const base = new URL(publicBaseUrl);
      if (
        base.protocol === 'https:' &&
        !base.username &&
        !base.password &&
        !base.search &&
        !base.hash &&
        parsed.origin === base.origin
      ) {
        prefix = `${base.pathname.replace(/\/+$/, '')}/`;
      }
    }

    if (!prefix && legacyS3Bucket && !parsed.port) {
      const bucketPrefix = `${legacyS3Bucket}.`;
      const serviceHost = parsed.hostname.slice(bucketPrefix.length);
      if (
        parsed.hostname.startsWith(bucketPrefix) &&
        (serviceHost === 's3.amazonaws.com' ||
          /^s3[.-][a-z]{2}(?:-[a-z]+)+-\d\.amazonaws\.com$/.test(serviceHost))
      ) {
        prefix = '/';
      }
    }

    if (!prefix || !parsed.pathname.startsWith(prefix)) return undefined;
    const key = decodeURIComponent(parsed.pathname.slice(prefix.length));
    return key || undefined;
  } catch {
    return undefined;
  }
};
