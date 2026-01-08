export interface GoogleOAuthConfig {
  clientId: string;
  clientSecret: string;
  callbackURL: string;
  allowedDomain: string;
  clientURL: string;
}

export const getGoogleOAuthConfig = (): GoogleOAuthConfig => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const clientURL = process.env.CLIENT_URL || 'http://localhost:3000';

  if (!clientId || !clientSecret) {
    throw new Error('Missing Google OAuth credentials in environment variables');
  }

  // Determine callback URL based on environment
  const isProduction = process.env.NODE_ENV === 'production';
  const serverURL = isProduction
    ? 'https://api.lepetitsaintthomas.com'
    : `http://localhost:${process.env.PORT || 4000}`;

  return {
    clientId,
    clientSecret,
    callbackURL: `${serverURL}/auth/google/callback`,
    allowedDomain: 'lepetitsaintthomas.com',
    clientURL,
  };
};
