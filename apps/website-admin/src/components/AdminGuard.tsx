"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Spinner } from "@lpst/shared-ui/spinner";
import { useAuth } from "@lpst/api-hooks/auth";

/** Redirects to the admin login (/) when the visitor isn't authenticated. */
export function AdminGuard({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace("/");
  }, [isAuthenticated, isLoading, router]);

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Spinner />
      </div>
    );
  }
  if (!isAuthenticated) return null;
  return <>{children}</>;
}
