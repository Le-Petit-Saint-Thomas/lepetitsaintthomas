"use client";

import { LogOut } from "lucide-react";
import { authClient } from "@lpst/mercurial-auth/client";

export async function signOutFromApp(assign: (url: string) => void = (url) => window.location.assign(url)) {
  await authClient.signOut();
  assign("/sign-in");
}

export function SignOutButton({ className = "button danger-neutral" }: { className?: string }) {
  return (
    <button aria-label="Se déconnecter" className={className} onClick={() => void signOutFromApp()} type="button">
      <LogOut size={16} />
      <span className="button-label">Se déconnecter</span>
    </button>
  );
}
