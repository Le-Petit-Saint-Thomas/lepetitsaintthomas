import type { Html } from 'effect/ui/html';

import { formatFrenchDateTime, MENU_TYPE_LABELS } from '../domain/models.ts';
import type { Menu, MenuType } from '../domain/models.ts';
import {
  AdminButton,
  AdminConfirmDialog,
  AdminIcon,
  AdminPageFrame,
  AdminSpinner,
  AdminSwitch,
  cx,
} from '../ui/Primitives.ts';

export interface MenusViewOptions<M> {
  readonly busyTypes: readonly MenuType[];
  readonly confirmDeleteType: MenuType | null;
  readonly error: string | null;
  readonly loading: boolean;
  readonly menus: readonly Menu[];
  readonly onCancelDelete: M;
  readonly onConfirmDelete: M;
  readonly onRequestDelete: (type: MenuType) => M;
  readonly onRetry: M;
  readonly onToggle: (type: MenuType) => M;
  readonly onUpload: (type: MenuType, isActive: boolean) => M;
}

const MenuCard = <M>(
  h: Html.H<M>,
  menu: Menu,
  busy: boolean,
  options: MenusViewOptions<M>
) => {
  const hasPdf = menu.pdfUrl !== null && menu.pdfUrl.length > 0;

  return h.div
    .key(menu.type)
    .class(cx('border-border border p-5', hasPdf ? 'bg-white' : 'bg-cream/40'))
    .children(
      h.div.class('mb-4 flex items-center justify-between gap-4').children(
        h.div.children(
          h.h2
            .class('text-foreground font-serif text-xl italic')
            .children(MENU_TYPE_LABELS[menu.type]),
          h.span
            .class('font-barlow text-foreground/45 text-xs')
            .children(menu.type)
        ),
        h.div.class('flex items-center gap-2.5').children(
          h.span
            .class('font-barlow text-foreground/55 text-xs')
            .children(menu.isActive ? 'Actif' : 'Inactif'),
          AdminSwitch(h, {
            ariaLabel: `Activer ${MENU_TYPE_LABELS[menu.type]}`,
            checked: menu.isActive,
            disabled: !hasPdf || busy,
            onToggle: () => options.onToggle(menu.type),
          })
        )
      ),
      h.div.class('flex flex-wrap items-center gap-3').children(
        hasPdf &&
          h.span
            .class(
              'font-barlow flex flex-1 items-center gap-2 text-sm text-emerald-700'
            )
            .children(AdminIcon(h, 'fileText'), 'PDF téléchargé'),
        hasPdf &&
          h.a
            .attrs({
              'aria-label': `Voir le menu PDF ${MENU_TYPE_LABELS[menu.type]}`,
              href: menu.pdfUrl ?? '#',
              rel: 'noopener noreferrer',
              target: '_blank',
            })
            .class(
              'border-border font-barlow text-foreground/80 hover:border-primary-solid hover:text-primary-solid focus-visible:ring-ring inline-flex h-11 items-center gap-2 border bg-white px-4 text-xs font-semibold tracking-[0.16em] uppercase transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none'
            )
            .children(AdminIcon(h, 'eye'), 'Voir'),
        hasPdf &&
          AdminButton(h, {
            children: [AdminIcon(h, 'upload'), 'Remplacer'],
            disabled: busy,
            onPress: options.onUpload(menu.type, menu.isActive),
            variant: 'outline',
          }),
        hasPdf &&
          AdminButton(h, {
            children: [AdminIcon(h, 'trash'), 'Supprimer'],
            disabled: busy,
            onPress: options.onRequestDelete(menu.type),
            variant: 'destructive',
          }),
        !hasPdf &&
          AdminButton(h, {
            children: [AdminIcon(h, 'upload'), 'Télécharger un PDF'],
            disabled: busy,
            onPress: options.onUpload(menu.type, false),
            variant: 'primary',
          })
      ),
      menu.updatedAt !== null &&
        h.p
          .class('font-barlow text-foreground/45 mt-3 text-xs')
          .children(
            `Dernière mise à jour : ${formatFrenchDateTime(menu.updatedAt)}`
          )
    );
};

export const MenusView = <M>(h: Html.H<M>, options: MenusViewOptions<M>) =>
  AdminPageFrame(h, {
    children: [
      options.error !== null &&
        h.div.class('py-10 text-center').children(
          h.p
            .class('font-barlow text-destructive mb-4 text-sm')
            .children(options.error),
          AdminButton(h, {
            children: ['Réessayer'],
            onPress: options.onRetry,
            variant: 'outline',
          })
        ),
      options.error === null &&
        options.loading &&
        h.div.class('flex justify-center py-16').children(AdminSpinner(h)),
      options.error === null &&
        !options.loading &&
        h.div
          .class('flex flex-col gap-4')
          .children(
            options.menus.map((menu) =>
              MenuCard(h, menu, options.busyTypes.includes(menu.type), options)
            )
          ),
      AdminConfirmDialog(h, {
        confirmLabel: 'Supprimer',
        description:
          options.confirmDeleteType !== null
            ? `Êtes-vous sûr de vouloir supprimer le menu « ${MENU_TYPE_LABELS[options.confirmDeleteType]} » ? Cette action est irréversible.`
            : '',
        loading:
          options.confirmDeleteType !== null &&
          options.busyTypes.includes(options.confirmDeleteType),
        onCancel: options.onCancelDelete,
        onConfirm: options.onConfirmDelete,
        open: options.confirmDeleteType !== null,
        title: 'Supprimer le menu',
      }),
    ],
    description:
      'Gérez les menus PDF de votre restaurant. Activez ou désactivez les menus selon la saison.',
    maxWidth: 'max-w-3xl',
    title: 'Gestion des Menus',
  });
