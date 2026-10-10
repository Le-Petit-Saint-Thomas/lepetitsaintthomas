// Single source for the backend API base URL.
//
// NEXT_PUBLIC_* vars are inlined at BUILD time, so a missing var would
// otherwise silently bake a localhost fallback into the client bundles and
// every visitor's request would hit (and fail against) localhost in prod.
// Asserting here fails the build instead — set NEXT_PUBLIC_API_URL in the
// environment (see .env.production) before building.
const configuredUrl = process.env.NEXT_PUBLIC_API_URL;

if (!configuredUrl) {
  throw new Error(
    'NEXT_PUBLIC_API_URL is not set. Define it in your environment ' +
      '(e.g. .env.production) before building.'
  );
}

const API_URL = configuredUrl;

export { API_URL };
