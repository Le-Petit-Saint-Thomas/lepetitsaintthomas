"use client";

import { Avatar, AvatarFallback } from "@lpst/mercurial-design-system/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@lpst/mercurial-design-system/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@lpst/mercurial-design-system/components/ui/dropdown-menu";
import {
  Sidebar as SidebarPrimitive,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarSeparator,
  useSidebar,
} from "@lpst/mercurial-design-system/components/ui/sidebar";
import type { LucideIcon } from "lucide-react";
import { BadgeCheck, ChevronsUpDown, LogOut } from "lucide-react";
import { type ReactNode, useState } from "react";
import { signOutFromApp } from "../sign-out-button";
import { BrandMark, BrandWordmark } from "./brand";
import { Header } from "./header";

export { SidebarProvider, SidebarInset };

interface SidebarItem {
  id: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
}

export interface SidebarUser {
  name: string;
  email: string;
  image?: string | null;
}

interface SidebarProps<Id extends string = string> {
  current: Id;
  items: Array<SidebarItem & { id: Id }>;
  onSelect: (id: Id) => void;
  user: SidebarUser;
}

export const ACCOUNT_MENU = {
  account: "Compte",
  signOut: "Se déconnecter",
} as const;

function isSettingsId(id: string): boolean {
  return id === "parametres";
}

export function userInitials(name: string): string {
  const parts = name.trim().split(/\s+/u).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return Array.from(parts[0] ?? "").slice(0, 2).join("").toLocaleUpperCase("fr-FR") || "?";
  const first = Array.from(parts[0] ?? "")[0] ?? "";
  const last = Array.from(parts[parts.length - 1] ?? "")[0] ?? "";
  return `${first}${last}`.toLocaleUpperCase("fr-FR") || "?";
}

export function AccountMenuItems({
  onShowAccount,
  onSignOut,
}: {
  onShowAccount: () => void;
  onSignOut: () => void;
}) {
  return (
    <>
      <button onClick={onShowAccount} type="button">
        {ACCOUNT_MENU.account}
      </button>
      <button aria-label={ACCOUNT_MENU.signOut} onClick={onSignOut} type="button">
        {ACCOUNT_MENU.signOut}
      </button>
    </>
  );
}

function NavButton<Id extends string>({
  current,
  item,
  onSelect,
}: {
  current: Id;
  item: SidebarItem & { id: Id };
  onSelect: (id: Id) => void;
}) {
  const { isMobile, setOpenMobile } = useSidebar();
  const Icon = item.icon;
  const isActive = current === item.id;
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        aria-current={isActive ? "page" : undefined}
        isActive={isActive}
        onClick={() => {
          onSelect(item.id);
          if (isMobile) setOpenMobile(false);
        }}
        tooltip={item.label}
      >
        <Icon />
        <span>{item.label}</span>
      </SidebarMenuButton>
      {item.badge ? <SidebarMenuBadge>{item.badge.toLocaleString("fr-FR")}</SidebarMenuBadge> : null}
    </SidebarMenuItem>
  );
}

function UserAvatar({ user }: { user: SidebarUser }) {
  const initials = userInitials(user.name);
  return (
    <Avatar className="h-8 w-8 rounded-lg">
      {user.image ? (
        <img alt="" className="aspect-square size-full" referrerPolicy="no-referrer" src={user.image} />
      ) : (
        <AvatarFallback className="rounded-lg">{initials}</AvatarFallback>
      )}
    </Avatar>
  );
}

function NavUser({
  user,
  onShowAccount,
  onSignOut,
}: {
  user: SidebarUser;
  onShowAccount: () => void;
  onSignOut: () => void;
}) {
  const { isMobile } = useSidebar();
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              aria-label="Menu du compte"
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
              size="lg"
            >
              <UserAvatar user={user} />
              <span className="grid min-w-0 flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium">{user.name}</span>
                <span className="text-muted-foreground truncate text-xs" title={user.email}>
                  {user.email}
                </span>
              </span>
              <ChevronsUpDown className="ml-auto size-4" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
            side={isMobile ? "bottom" : "right"}
            sideOffset={4}
          >
            <DropdownMenuGroup>
              <DropdownMenuLabel className="p-0 font-normal">
                <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                  <UserAvatar user={user} />
                  <span className="grid min-w-0 flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-medium">{user.name}</span>
                    <span className="text-muted-foreground truncate text-xs">{user.email}</span>
                  </span>
                </div>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem onSelect={onShowAccount}>
                <BadgeCheck />
                {ACCOUNT_MENU.account}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onSignOut}>
                <LogOut />
                {ACCOUNT_MENU.signOut}
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}

function AccountDialog({
  open,
  onOpenChange,
  user,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: SidebarUser;
}) {
  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Compte</DialogTitle>
          <DialogDescription>Identité de la session Google sur cet appareil.</DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-3">
          <UserAvatar user={user} />
          <div className="grid min-w-0">
            <p className="truncate font-medium">{user.name}</p>
            <p className="text-muted-foreground truncate text-sm">{user.email}</p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function Sidebar<Id extends string>({
  current,
  items,
  onSelect,
  user,
}: SidebarProps<Id>) {
  const [accountOpen, setAccountOpen] = useState(false);
  const mainItems = items.filter((item) => !isSettingsId(item.id) && item.id !== "documents");
  const documentItem = items.find((item) => item.id === "documents");
  const settingsItem = items.find((item) => isSettingsId(item.id));

  return (
    <>
      <SidebarPrimitive
        collapsible="icon"
        sheetDescription="Navigation de l'application."
        sheetTitle="Menu de navigation"
      >
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton asChild size="lg">
                <div>
                  <BrandMark />
                  <BrandWordmark className="truncate font-semibold tracking-tight" />
                </div>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>Suivi</SidebarGroupLabel>
            <SidebarGroupContent>
              <nav aria-label="Vues principales">
                <SidebarMenu>
                  {mainItems.map((item) => (
                    <NavButton current={current} item={item} key={item.id} onSelect={onSelect} />
                  ))}
                </SidebarMenu>
              </nav>
            </SidebarGroupContent>
          </SidebarGroup>
          {documentItem ? <SidebarGroup><SidebarGroupLabel>Sources</SidebarGroupLabel><SidebarGroupContent><nav aria-label="Documents"><SidebarMenu><NavButton current={current} item={documentItem} onSelect={onSelect} /></SidebarMenu></nav></SidebarGroupContent></SidebarGroup> : null}
        </SidebarContent>
        <SidebarFooter>
          {settingsItem ? (
            <>
              <SidebarSeparator />
              <nav aria-label="Paramètres du compte">
                <SidebarMenu>
                  <NavButton current={current} item={settingsItem} onSelect={onSelect} />
                </SidebarMenu>
              </nav>
            </>
          ) : null}
          <NavUser
            onShowAccount={() => setAccountOpen(true)}
            onSignOut={() => void signOutFromApp()}
            user={user}
          />
        </SidebarFooter>
        <SidebarRail aria-label="Réduire ou agrandir le menu" title="Réduire ou agrandir le menu" />
      </SidebarPrimitive>
      <AccountDialog onOpenChange={setAccountOpen} open={accountOpen} user={user} />
    </>
  );
}

export function AppChrome<Id extends string>({
  children,
  current,
  items,
  onSelect,
  page,
  pages,
  user,
}: SidebarProps<Id> & {
  children?: ReactNode;
  page: string;
  pages: string[];
}) {
  return (
    <SidebarProvider>
      <Sidebar current={current} items={items} onSelect={onSelect} user={user} />
      <SidebarInset>
        <Header page={page} pages={pages} />
        <div className="flex flex-1 flex-col gap-4 px-4 py-4 md:px-6 md:py-5">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}
