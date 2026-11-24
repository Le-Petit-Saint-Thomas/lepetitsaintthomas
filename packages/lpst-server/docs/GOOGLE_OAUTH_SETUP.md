# Google OAuth2 Setup Guide for Le Petit Saint Thomas

This document explains how to configure Google OAuth2 authentication for the backend server.

## Overview

The authentication system uses Google OAuth2 with the authorization code flow (server-side). Only users with `@lepetitsaintthomas.com` email addresses are allowed to access the admin panel (`packages/lpst-admin` — admin.lepetitsaintthomas.com in production, `http://localhost:3001` in dev).

## Architecture

### Backend Flow

1. User clicks "Login with Google" on the frontend
2. Frontend redirects to `/auth/google` on the backend
3. Backend redirects to Google's OAuth consent screen
4. User authenticates with Google
5. Google redirects back to `/auth/google/callback` with an authorization code
6. Backend exchanges the code for tokens
7. Backend validates the email domain (`@lepetitsaintthomas.com`)
8. If valid, creates/updates user in database and sets session
9. Backend redirects to the admin app: `ADMIN_CLIENT_URL`, falling back to `${CLIENT_URL}/admin`, which the restaurant site permanently redirects to the admin host (query strings preserved)

### Endpoints

| Endpoint                | Method   | Description                           |
| ----------------------- | -------- | ------------------------------------- |
| `/auth/google`          | GET      | Initiates Google OAuth flow           |
| `/auth/google/callback` | GET      | Handles OAuth callback from Google    |
| `/auth/status`          | GET      | Returns current authentication status |
| `/auth/me`              | GET      | Returns current user info (protected) |
| `/auth/logout`          | POST/GET | Logs out the user                     |

## Google Cloud Console Configuration

### 1. Prerequisites

- Access to Google Cloud Console
- A Google Cloud project

### 2. Configure OAuth Consent Screen

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Navigate to **APIs & Services** > **OAuth consent screen**
3. Configure the consent screen:
   - **User Type**: External (unless you have Google Workspace)
   - **App name**: Le Petit Saint Thomas
   - **User support email**: Your email
   - **Authorized domains**: `lepetitsaintthomas.com`
   - **Developer contact email**: Your email

### 3. Create OAuth Credentials

1. Navigate to **APIs & Services** > **Credentials**
2. Click **Create Credentials** > **OAuth client ID**
3. Select **Web application**
4. Configure:

   - **Name**: Le Petit Saint Thomas
   - **Authorized JavaScript origins**:
     - `http://localhost:4000` (development)
     - `https://localhost:4000` (development with HTTPS)
     - `https://api.lepetitsaintthomas.com` (production)
   - **Authorized redirect URIs**:
     - `http://localhost:4000/auth/google/callback` (development)
     - `https://localhost:4000/auth/google/callback` (development with HTTPS)
     - `https://api.lepetitsaintthomas.com/auth/google/callback` (production)

5. Save and copy the **Client ID** and **Client Secret**

## Environment Variables

### Backend (.env)

```bash
# Server configuration
PORT=4000
NODE_ENV=development  # or 'production'

# Client URL (fallback base for redirects after auth)
CLIENT_URL=http://localhost:3000  # or https://lepetitsaintthomas.com

# Where OAuth login/logout flows land the admin user. Optional — defaults to
# ${CLIENT_URL}/admin, which the restaurant site redirects to the admin host.
ADMIN_CLIENT_URL=http://localhost:3001  # or https://admin.lepetitsaintthomas.com

# Session configuration
SESSION_KEY=your-secure-random-session-key-at-least-32-chars

# Google OAuth
GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-google-client-secret

# Database
DATABASE_URL=postgresql://user:password@host:5432/database
```

### Admin frontend (`packages/lpst-admin`)

The admin app's committed `.env.development` / `.env.production` already set:

```bash
# API URL
NEXT_PUBLIC_API_URL=http://localhost:4000  # or https://api.lepetitsaintthomas.com
```

## Database Migration

Run the migration to create the User table:

```bash
pnpm run prisma:deploy  # for localhost
pnpm run prisma:deploy:prod  # for production
```

## Security Features

### Domain Restriction

Only email addresses ending with `@lepetitsaintthomas.com` are allowed to authenticate. This is enforced in the Passport strategy:

```typescript
const emailDomain = email.split('@')[1];
if (emailDomain !== 'lepetitsaintthomas.com') {
  return done(new Error('Only @lepetitsaintthomas.com emails allowed'));
}
```

### Session Security

- Sessions are HTTP-only cookies (not accessible via JavaScript)
- In production, cookies are secure (HTTPS only)
- SameSite policy prevents CSRF attacks
- 24-hour session expiration

### CORS Configuration

Only specific origins are allowed:

- `http://localhost:3000` (development)
- `https://localhost:3000` (development)
- `http://localhost:3001` (admin app development)
- `https://lepetitsaintthomas.com` (production)
- `https://www.lepetitsaintthomas.com` (production)
- `https://admin.lepetitsaintthomas.com` (admin app production)

## Testing Locally

1. Set up environment variables in `.env.localhost` (include `ADMIN_CLIENT_URL=http://localhost:3001` so the flow lands back on the local admin app)
2. Run database migration: `pnpm run prisma:deploy`
3. Start the server: `pnpm run start:dev`
4. In another terminal, start the admin app: `pnpm run dev` (in `packages/lpst-admin`)
5. Navigate to `http://localhost:3001`
6. Click "Login with Google"
7. Authenticate with a `@lepetitsaintthomas.com` email

## Production Deployment

1. Set environment variables for production
2. Ensure `NODE_ENV=production`
3. Run migration: `pnpm run prisma:deploy:prod`
4. Deploy the application

## Troubleshooting

### "redirect_uri_mismatch" Error

Ensure the redirect URI in Google Console exactly matches:

- Dev: `http://localhost:4000/auth/google/callback`
- Prod: `https://api.lepetitsaintthomas.com/auth/google/callback`

### "Only @lepetitsaintthomas.com emails allowed" Error

The user is trying to authenticate with an email from a different domain.

### Session Not Persisting

- Check `SESSION_KEY` is set
- In production, ensure you're using HTTPS
- Verify CORS credentials are enabled

### CORS Errors

- Ensure `withCredentials: true` in frontend requests
- Verify the origin is in the allowed origins list
