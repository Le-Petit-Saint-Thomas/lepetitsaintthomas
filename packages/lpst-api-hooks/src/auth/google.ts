import { passkeyClient } from '@better-auth/passkey/client';
import { createAuthClient } from 'better-auth/react';
import { useCallback, useMemo } from 'react';

import { API_URL } from '../config/api';

// The server's Better Auth routes (lpst-server, src/auth): the session
// cookie belongs to the API's origin, so every call carries credentials.
const authClient = createAuthClient({
  basePath: '/auth',
  baseURL: API_URL,
  fetchOptions: { credentials: 'include' },
  plugins: [passkeyClient()],
});

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  firstName: string;
  lastName: string;
  picture?: string;
}

export interface AuthStatus {
  authenticated: boolean;
  user?: AuthUser;
}

// Google sends the browser back here; a refused account lands on the same
// page with the error the sign-in screen explains.
const login = () => {
  const { origin } = window.location;

  void authClient.signIn.social({
    callbackURL: `${origin}/`,
    errorCallbackURL: `${origin}/?error=auth_failed`,
    provider: 'google',
  });
};

/** Signs in with a passkey registered earlier; false when it did not work. */
const loginWithPasskey = async (): Promise<boolean> => {
  const result = await authClient.signIn.passkey();

  return result.error === null || result.error === undefined;
};

/**
 * Registers a passkey for the signed-in person on this device; false when
 * the browser or the person refused.
 */
const registerPasskey = async (name?: string): Promise<boolean> => {
  const result = await authClient.passkey.addPasskey(
    name === undefined ? {} : { name }
  );

  return result.error === null || result.error === undefined;
};

export const useGoogleAuth = () => {
  const { data, error, isPending, refetch } = authClient.useSession();

  const user = useMemo<AuthUser | undefined>(() => {
    if (!data?.user) {
      return;
    }

    const [firstName = '', ...rest] = data.user.name.split(' ');

    const signedIn: AuthUser = {
      displayName: data.user.name,
      email: data.user.email,
      firstName,
      id: data.user.id,
      lastName: rest.join(' '),
    };

    if (data.user.image) {
      signedIn.picture = data.user.image;
    }

    return signedIn;
  }, [data]);

  const logout = useCallback(async () => {
    try {
      await authClient.signOut();
      refetch();
    } catch (logoutError) {
      console.error('Logout failed:', logoutError);
    }
  }, [refetch]);

  return {
    isAuthenticated: user !== undefined,
    isError: error,
    isLoading: isPending,
    login,
    loginWithPasskey,
    logout,
    mutate: refetch,
    registerPasskey,
    user,
  };
};
