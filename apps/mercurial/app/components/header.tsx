"use client";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@lpst/mercurial-design-system/components/ui/breadcrumb";
import { Separator } from "@lpst/mercurial-design-system/components/ui/separator";
import { SidebarTrigger } from "@lpst/mercurial-design-system/components/ui/sidebar";
import { Fragment, type ReactNode } from "react";

interface HeaderProps {
  children?: ReactNode;
  page: string;
  pages: string[];
}

export function Header({ children, page, pages }: HeaderProps) {
  return (
    <header
      className="flex h-12 shrink-0 items-center gap-2 border-b transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12"
      data-slot="app-header"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2 px-3">
        <SidebarTrigger aria-label="Ouvrir ou fermer le menu" className="-ml-1" />
        <Separator
          className="mr-1 data-[orientation=vertical]:h-4"
          orientation="vertical"
        />
        <Breadcrumb aria-label="Fil d'Ariane">
          <BreadcrumbList>
            {pages.map((item) => (
              <Fragment key={item}>
                <BreadcrumbItem className="hidden md:flex">
                  <span>{item}</span>
                </BreadcrumbItem>
                <BreadcrumbSeparator className="hidden md:list-item" />
              </Fragment>
            ))}
            <BreadcrumbItem>
              <BreadcrumbPage>{page}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>
      {children ? <div className="flex shrink-0 items-center gap-2 px-3">{children}</div> : null}
    </header>
  );
}
