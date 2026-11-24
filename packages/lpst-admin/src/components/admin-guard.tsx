'use client';

import { useAuth } from 'lpst-api-hooks/auth';
import { Spinner } from 'lpst-ui/components/spinner';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** Redirects to the admin login (/) when the visitor isn't authenticated. */
export const AdminGuard = ({ children }: { children: React.ReactNode }) => {
  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace('/');
    }
  }, [isAuthenticated, isLoading, router]);

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Spinner />
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  return children;
};
