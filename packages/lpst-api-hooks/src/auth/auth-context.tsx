import type { ReactNode } from 'react';
import React, { createContext, useContext, useMemo } from 'react';

import type { AuthUser } from './google';
import { useGoogleAuth } from './google';

interface AuthContextType {
  user: AuthUser | undefined;
  isAuthenticated: boolean;
  isLoading: boolean;
  isError: boolean;
  login: () => void;
  loginWithPasskey: () => Promise<boolean>;
  registerPasskey: (name?: string) => Promise<boolean>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const {
    user,
    isAuthenticated,
    isLoading,
    isError,
    login,
    loginWithPasskey,
    logout,
    registerPasskey,
  } = useGoogleAuth();

  const value = useMemo(
    () => ({
      isAuthenticated,
      isError: Boolean(isError),
      isLoading,
      login,
      loginWithPasskey,
      logout,
      registerPasskey,
      user,
    }),
    [
      isAuthenticated,
      isError,
      isLoading,
      login,
      loginWithPasskey,
      logout,
      registerPasskey,
      user,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);

  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }

  return context;
};
