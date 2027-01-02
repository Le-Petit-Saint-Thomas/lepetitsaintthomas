import type { Html } from 'effect/ui/html';

import type { AdminUser } from '../domain/models.ts';
import type { AdminIconName } from '../ui/Primitives.ts';
import { AdminButton, AdminIcon } from '../ui/Primitives.ts';

export type AdminSectionId =
  | 'menus'
  | 'announcement'
  | 'bookings'
  | 'availability'
  | 'giftCards';

export interface HomeViewOptions<M> {
  readonly onNavigateSection: (section: AdminSectionId) => M;
  readonly onRegisterPasskey: M;
  readonly passkeyState: 'idle' | 'added' | 'failed';
  readonly registeringPasskey: boolean;
  readonly user: AdminUser;
}

const QUICK_LINKS: readonly {
  readonly description: string;
  readonly icon: AdminIconName;
  readonly id: AdminSectionId;
  readonly label: string;
}[] = [
  {
    description: 'Publier, activer ou remplacer les cartes PDF saisonnières.',
    icon: 'fileText',
    id: 'menus',
    label: 'Menus',
  },
  {
    description:
      "Rédiger et activer la fenêtre d'annonce sur la page d'accueil.",
    icon: 'megaphone',
    id: 'announcement',
    label: 'Popup',
  },
  {
    description:
      'Consulter les demandes de table / traiteur et exporter les emails.',
    icon: 'clipboardList',
    id: 'bookings',
    label: 'Réservations',
  },
  {
    description: 'Bloquer les jours fériés et périodes de congés annuels.',
    icon: 'calendarOff',
    id: 'availability',
    label: 'Disponibilités',
  },
  {
    description:
      "Suivre l'évolution des ventes de coffrets cadeaux d'une année sur l'autre.",
    icon: 'gift',
    id: 'giftCards',
    label: 'Bons cadeaux',
  },
];

export const HomeView = <M>(h: Html.H<M>, options: HomeViewOptions<M>) => {
  const firstName =
    options.user.firstName.length > 0
      ? options.user.firstName
      : options.user.displayName;

  return h.div
    .class('mx-auto w-full max-w-4xl px-5 py-12 md:px-10 md:py-16')
    .children(
      h.p
        .class(
          'font-barlow text-primary-solid text-xs font-semibold tracking-[0.18em] uppercase'
        )
        .children('Administration'),
      h.h1
        .class('text-foreground mt-3 font-serif text-4xl italic md:text-5xl')
        .children(`Bonjour ${firstName}`),
      h.p
        .class(
          'font-barlow text-foreground/65 mt-4 max-w-xl text-sm leading-relaxed font-light'
        )
        .children(
          "Bienvenue sur le panneau d'administration du Petit Saint Thomas. Utilisez le menu ou les raccourcis ci-dessous pour gérer les menus, la popup, les réservations, les disponibilités et suivre les ventes de bons cadeaux."
        ),
      h.div.class('mt-10 grid gap-4 sm:grid-cols-2').children(
        QUICK_LINKS.map((card) =>
          h.button
            .key(card.id)
            .attr('type', 'button')
            .class(
              'border-border hover:border-primary-solid focus-visible:ring-ring group flex cursor-pointer flex-col items-start gap-2 border bg-white p-5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none'
            )
            .on('click', options.onNavigateSection(card.id))
            .children(
              h.span
                .class(
                  'text-primary-solid flex items-center gap-2 font-serif text-xl italic'
                )
                .children(AdminIcon(h, card.icon, 'size-4'), card.label),
              h.span
                .class(
                  'font-barlow text-foreground/65 text-sm leading-relaxed font-light'
                )
                .children(card.description)
            )
        )
      ),
      h.div.class('border-border mt-10 max-w-xl border bg-white p-6').children(
        h.h2
          .class(
            'font-barlow text-foreground flex items-center gap-2 text-xs font-semibold tracking-[0.14em] uppercase'
          )
          .children(AdminIcon(h, 'key', 'size-4 text-primary'), "Clé d'accès"),
        h.p
          .class(
            'font-barlow text-foreground/65 mt-2 text-sm leading-relaxed font-light'
          )
          .children(
            "Enregistrez une clé d'accès sur cet appareil pour vous connecter avec votre empreinte, votre visage ou votre code, sans repasser par Google."
          ),
        h.div.class('mt-4').children(
          AdminButton(h, {
            children: [
              options.registeringPasskey
                ? 'Enregistrement…'
                : "Ajouter une clé d'accès",
            ],
            disabled: options.registeringPasskey,
            onPress: options.onRegisterPasskey,
            size: 'sm',
            variant: 'outline',
          })
        ),
        options.passkeyState === 'added' &&
          h.p
            .attr('aria-live', 'polite')
            .class('font-barlow text-foreground/75 mt-3 text-sm')
            .children("Clé d'accès enregistrée sur cet appareil."),
        options.passkeyState === 'failed' &&
          h.p
            .attr('aria-live', 'polite')
            .class('font-barlow text-destructive mt-3 text-sm')
            .children("La clé d'accès n'a pas pu être enregistrée.")
      )
    );
};
