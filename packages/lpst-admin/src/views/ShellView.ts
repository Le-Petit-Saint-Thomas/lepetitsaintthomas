import type { View } from 'effect/ui';
import type { Html } from 'effect/ui/html';

import { findProperty, PROPERTIES } from '../domain/models.ts';
import type { AdminUser, PropertyId } from '../domain/models.ts';
import type { AdminRoute } from '../routes.ts';
import type { AdminIconName } from '../ui/Primitives.ts';
import { AdminIcon, cx } from '../ui/Primitives.ts';
import type { AdminSectionId } from './HomeView.ts';

const NAV_ENTRIES: readonly {
  readonly icon: AdminIconName;
  readonly id: AdminSectionId;
  readonly label: string;
  readonly routeTag: AdminRoute['_tag'];
}[] = [
  { icon: 'fileText', id: 'menus', label: 'Menus', routeTag: 'Menus' },
  {
    icon: 'megaphone',
    id: 'announcement',
    label: 'Popup',
    routeTag: 'Announcement',
  },
  {
    icon: 'clipboardList',
    id: 'bookings',
    label: 'Réservations',
    routeTag: 'Bookings',
  },
  {
    icon: 'calendarOff',
    id: 'availability',
    label: 'Disponibilités',
    routeTag: 'Availability',
  },
  {
    icon: 'gift',
    id: 'giftCards',
    label: 'Bons cadeaux',
    routeTag: 'GiftCards',
  },
];

export interface ShellViewOptions<M> {
  readonly activePropertyId: PropertyId;
  readonly activeRoute: AdminRoute;
  readonly content: View.Input<M>;
  readonly mobileDrawerOpen: boolean;
  readonly onCloseMobileDrawer: M;
  readonly onNavigateHome: M;
  readonly onNavigateSection: (section: AdminSectionId) => M;
  readonly onOpenMobileDrawer: M;
  readonly onSelectProperty: (propertyId: PropertyId) => M;
  readonly onSignOut: M;
  readonly user: AdminUser;
}

const ComingSoonPanel = <M>(
  h: Html.H<M>,
  propertyName: string,
  siteUrl: string
) =>
  h.div
    .class(
      'mx-auto flex min-h-[70vh] max-w-xl flex-col items-center justify-center px-6 py-16 text-center'
    )
    .children(
      h.p
        .class(
          'font-barlow text-primary-solid text-xs font-semibold tracking-[0.18em] uppercase'
        )
        .children('Bientôt disponible'),
      h.h1
        .class('text-foreground mt-3 font-serif text-3xl italic md:text-4xl')
        .children(propertyName),
      h.p
        .class(
          'font-barlow text-foreground/65 mt-4 text-sm leading-relaxed font-light'
        )
        .children(
          "L'espace d'administration de cet établissement sera bientôt connecté ici. En attendant, vous pouvez consulter le site public."
        ),
      h.a
        .attrs({
          href: siteUrl,
          rel: 'noopener noreferrer',
          target: '_blank',
        })
        .class(
          'border-primary-solid bg-primary-solid font-barlow hover:text-primary-solid focus-visible:ring-ring mt-6 inline-flex items-center gap-2 border px-5 py-3 text-xs font-semibold tracking-[0.16em] text-white uppercase transition-colors hover:bg-transparent focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none'
        )
        .children(AdminIcon(h, 'externalLink', 'size-3.5'), 'Voir le site')
    );

const SidebarContent = <M>(
  h: Html.H<M>,
  options: ShellViewOptions<M>,
  prefix: 'desktop' | 'mobile'
) => {
  const property = findProperty(options.activePropertyId);
  const navDisabled = property.status !== 'live';
  const isMobile = prefix === 'mobile';

  return h.div.class('bg-cream flex h-full flex-col').children(
    h.div
      .class(
        cx(
          'border-border border-b',
          isMobile
            ? 'flex items-center justify-between gap-3 py-3 pr-2 pl-4'
            : 'px-5 py-4'
        )
      )
      .children(
        h.button
          .attrs({ 'aria-label': 'Accueil administration', type: 'button' })
          .class(
            cx(
              'focus-visible:ring-ring flex cursor-pointer items-center focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none',
              isMobile
                ? 'min-w-0 flex-1 justify-start'
                : 'w-full justify-center'
            )
          )
          .on('click', options.onNavigateHome)
          .children(
            h.img
              .attrs({
                alt: 'Le Petit Saint Thomas',
                height: '32',
                src: '/logos/logo-orange.svg',
                width: '227',
              })
              .class(
                isMobile ? 'h-auto max-h-6 w-auto max-w-full' : 'h-6 w-auto'
              )
          ),
        isMobile &&
          h.button
            .attrs({ 'aria-label': 'Fermer le menu', type: 'button' })
            .class(
              'text-foreground/65 hover:text-primary-solid focus-visible:ring-ring inline-flex size-11 shrink-0 cursor-pointer items-center justify-center transition-colors focus-visible:ring-2 focus-visible:outline-none'
            )
            .on('click', options.onCloseMobileDrawer)
            .children(AdminIcon(h, 'x', 'size-5'))
      ),
    h.div.class('border-border border-b px-3 py-3').children(
      h.label
        .attr('for', `${prefix}-property-switcher`)
        .class('sr-only')
        .children('Établissement'),
      h.div.class('relative').children(
        h.select
          .attr('id', `${prefix}-property-switcher`)
          .class(
            'border-border bg-white font-barlow text-foreground hover:border-primary/60 focus-visible:border-ring focus-visible:ring-ring/30 h-10 w-full cursor-pointer appearance-none border pr-9 pl-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2'
          )
          .value(options.activePropertyId)
          .on('change', ({ value }) =>
            options.onSelectProperty(value === 'leclos' ? 'leclos' : 'lpst')
          )
          .children(
            PROPERTIES.map((prop) =>
              h.option
                .key(prop.id)
                .attr('value', prop.id)
                .children(
                  prop.status === 'coming_soon'
                    ? `${prop.shortName} (bientôt)`
                    : prop.shortName
                )
            )
          ),
        AdminIcon(
          h,
          'chevronDown',
          'text-foreground/45 pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 shrink-0'
        )
      ),
      h.a
        .attrs({
          href: property.siteUrl,
          rel: 'noopener noreferrer',
          target: '_blank',
        })
        .class(
          'font-barlow text-primary-solid focus-visible:ring-ring mt-2 flex items-center gap-2 px-1 py-1.5 text-xs font-semibold tracking-[0.14em] uppercase transition-opacity hover:opacity-70 focus-visible:ring-2 focus-visible:outline-none'
        )
        .children(AdminIcon(h, 'externalLink', 'size-3.5'), 'Voir le site')
    ),
    h.nav
      .attr('aria-label', 'Navigation administration')
      .class('flex flex-col py-3')
      .children(
        NAV_ENTRIES.map((entry) => {
          const active = options.activeRoute._tag === entry.routeTag;
          const base =
            'flex items-center gap-3 border-l-2 px-4 py-2.5 font-barlow text-sm text-left transition-colors';

          if (navDisabled) {
            return h.span
              .key(entry.id)
              .attr('aria-disabled', 'true')
              .class(
                cx(
                  base,
                  'text-foreground/30 cursor-not-allowed border-transparent'
                )
              )
              .children(AdminIcon(h, entry.icon), entry.label);
          }

          return h.button
            .key(entry.id)
            .attrs({
              'aria-current': active ? 'page' : undefined,
              type: 'button',
            })
            .class(
              cx(
                base,
                'focus-visible:ring-ring cursor-pointer focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset',
                active
                  ? 'border-primary-solid text-primary-solid bg-white font-medium'
                  : 'text-foreground/70 hover:text-foreground border-transparent hover:bg-white/60'
              )
            )
            .on('click', options.onNavigateSection(entry.id))
            .children(AdminIcon(h, entry.icon), entry.label);
        })
      ),
    h.div.class('border-border mt-auto border-t px-4 py-4').children(
      h.div.class('mb-3 flex items-center gap-3').children(
        options.user.picture !== null &&
          h.img
            .attrs({
              alt: '',
              height: '36',
              referrerpolicy: 'no-referrer',
              src: options.user.picture,
              width: '36',
            })
            .class('size-9 rounded-full object-cover'),
        options.user.picture === null &&
          h.div.class('bg-cream-2 size-9 shrink-0 rounded-full'),
        h.div
          .class('min-w-0')
          .children(
            h.p
              .class('font-barlow text-foreground truncate text-sm font-medium')
              .children(options.user.displayName),
            h.p
              .class('font-barlow text-foreground/55 truncate text-xs')
              .children(options.user.email)
          )
      ),
      h.button
        .attr('type', 'button')
        .class(
          'border-border font-barlow text-foreground/75 hover:border-primary-solid hover:text-primary-solid focus-visible:ring-ring flex w-full cursor-pointer items-center gap-2 border bg-white px-3 py-2 text-xs font-semibold tracking-[0.14em] uppercase transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none'
        )
        .on('click', options.onSignOut)
        .children(AdminIcon(h, 'logOut'), 'Déconnexion')
    )
  );
};

export const ShellView = <M>(h: Html.H<M>, options: ShellViewOptions<M>) => {
  const property = findProperty(options.activePropertyId);
  const comingSoon = property.status !== 'live';

  return h.div.class('bg-cream min-h-screen md:flex').children(
    h.aside
      .class(
        'border-border sticky top-0 hidden h-screen w-60 shrink-0 border-r md:block'
      )
      .children(SidebarContent(h, options, 'desktop')),
    h.header
      .class(
        'border-border grid grid-cols-[2.75rem_1fr_2.75rem] items-center border-b bg-white px-3 py-2 md:hidden'
      )
      .children(
        h.span.attr('aria-hidden', 'true').class('size-11'),
        h.button
          .attrs({ 'aria-label': 'Accueil administration', type: 'button' })
          .class(
            'focus-visible:ring-ring flex min-h-11 cursor-pointer items-center justify-center focus-visible:ring-2 focus-visible:outline-none'
          )
          .on('click', options.onNavigateHome)
          .children(
            h.img
              .attrs({
                alt: 'Le Petit Saint Thomas',
                height: '40',
                src: '/logos/logo-orange.svg',
                width: '160',
              })
              .class('h-6 w-auto')
          ),
        h.button
          .attrs({
            'aria-expanded': options.mobileDrawerOpen ? 'true' : 'false',
            'aria-label': 'Ouvrir le menu',
            type: 'button',
          })
          .class(
            'text-foreground/75 hover:text-primary-solid focus-visible:ring-ring inline-flex size-11 cursor-pointer items-center justify-center justify-self-end transition-colors focus-visible:ring-2 focus-visible:outline-none'
          )
          .on('click', options.onOpenMobileDrawer)
          .children(AdminIcon(h, 'menu', 'size-6'))
      ),
    options.mobileDrawerOpen &&
      h.div.class('fixed inset-0 z-50 md:hidden').children(
        h.div
          .attr('aria-hidden', 'true')
          .class('absolute inset-0 bg-black/40')
          .on('click', options.onCloseMobileDrawer),
        h.div
          .attrs({
            'aria-label': 'Menu de navigation',
            'aria-modal': 'true',
            role: 'dialog',
          })
          .class(
            'border-border absolute inset-y-0 left-0 w-72 max-w-[82%] border-r shadow-xl'
          )
          .children(SidebarContent(h, options, 'mobile'))
      ),
    h.main
      .class('min-w-0 flex-1')
      .children(
        comingSoon
          ? ComingSoonPanel(h, property.name, property.siteUrl)
          : options.content
      )
  );
};
