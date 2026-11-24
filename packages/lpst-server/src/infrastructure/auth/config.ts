export interface GoogleOAuthConfig {
  clientId: string;
  clientSecret: string;
  callbackURL: string;
  allowedDomain: string;
  clientURL: string;
  adminClientURL: string;
}

export const getGoogleOAuthConfig = (): GoogleOAuthConfig => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const clientURL = process.env.CLIENT_URL || 'http://localhost:3000';

  // Where the OAuth flow lands the user. The admin UI lives in its own app
  // (packages/lpst-admin — admin.lepetitsaintthomas.com). Until ADMIN_CLIENT_URL
  // is set on the box, fall back to the old `${CLIENT_URL}/admin` path, which
  // the restaurant app permanently redirects to the admin host (query strings
  // preserved), so the flow keeps working either way.
  const adminClientURL = process.env.ADMIN_CLIENT_URL || `${clientURL}/admin`;

  // Use SERVER_URL env variable, fallback to localhost
  const serverURL = process.env.SERVER_URL || `http://localhost:${process.env.PORT || 4000}`;

  if (!clientId || !clientSecret) {
    throw new Error('Missing Google OAuth credentials in environment variables');
  }

  console.log('serverURL', serverURL);

  return {
    adminClientURL,
    allowedDomain: 'lepetitsaintthomas.com',
    callbackURL: `${serverURL}/auth/google/callback`,
    clientId,
    clientSecret,
    clientURL,
  };
};
