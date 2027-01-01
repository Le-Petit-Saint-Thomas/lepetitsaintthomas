import type { View } from 'effect/ui';
import type { Html } from 'effect/ui/html';
import { Button, Switch } from 'effect/ui/kit';

import type { ToastItem } from '../domain/models.ts';

export const cx = (
  ...parts: readonly (string | false | null | undefined)[]
): string =>
  parts
    .filter(
      (part): part is string => typeof part === 'string' && part.length > 0
    )
    .join(' ');

export type AdminIconName =
  | 'alert'
  | 'calendar'
  | 'calendarOff'
  | 'check'
  | 'chevronDown'
  | 'chevronLeft'
  | 'chevronRight'
  | 'chevronsUpDown'
  | 'clipboardList'
  | 'download'
  | 'externalLink'
  | 'eye'
  | 'fileText'
  | 'gift'
  | 'key'
  | 'logOut'
  | 'megaphone'
  | 'menu'
  | 'save'
  | 'trash'
  | 'upload'
  | 'x';

const ICON_PATHS: Readonly<Record<AdminIconName, readonly string[]>> = {
  alert: [
    'M12 9v4',
    'M12 17h.01',
    'M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z',
  ],
  calendar: [
    'M8 2v4',
    'M16 2v4',
    'M3 10h18',
    'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z',
  ],
  calendarOff: [
    'M4.2 4.2A2 2 0 0 0 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 1.82-1.18',
    'M21 15.5V6a2 2 0 0 0-2-2H9.5',
    'M16 2v4',
    'M3 10h7',
    'M21 10h-5.5',
    'm2 2 20 20',
  ],
  check: ['M20 6 9 17l-5-5'],
  chevronDown: ['m6 9 6 6 6-6'],
  chevronLeft: ['m15 18-6-6 6-6'],
  chevronRight: ['m9 18 6-6-6-6'],
  chevronsUpDown: ['m7 15 5 5 5-5', 'm7 9 5-5 5 5'],
  clipboardList: [
    'M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2',
    'M9 2h6v4H9z',
    'M12 11h4',
    'M12 16h4',
    'M8 11h.01',
    'M8 16h.01',
  ],
  download: [
    'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4',
    'm7 10 5 5 5-5',
    'M12 15V3',
  ],
  externalLink: [
    'M15 3h6v6',
    'M10 14 21 3',
    'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6',
  ],
  eye: [
    'M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0',
    'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  ],
  fileText: [
    'M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z',
    'M14 2v4a2 2 0 0 0 2 2h4',
    'M10 9H8',
    'M16 13H8',
    'M16 17H8',
  ],
  gift: [
    'M20 12v10H4V12',
    'M2 7h20v5H2Z',
    'M12 22V7',
    'M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7Z',
    'M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7Z',
  ],
  key: [
    'm15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4',
    'm21 2-9.6 9.6',
    'M7.5 11.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Z',
  ],
  logOut: [
    'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4',
    'm16 17 5-5-5-5',
    'M21 12H9',
  ],
  megaphone: ['m3 11 18-5v12L3 14v-3Z', 'M11.6 16.8a3 3 0 1 1-5.8-1.6'],
  menu: ['M4 12h16', 'M4 6h16', 'M4 18h16'],
  save: [
    'M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z',
    'M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7',
    'M7 3v4a1 1 0 0 0 1 1h7',
  ],
  trash: [
    'M3 6h18',
    'M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6',
    'M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2',
  ],
  upload: [
    'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4',
    'm17 8-5-5-5 5',
    'M12 3v12',
  ],
  x: ['M18 6 6 18', 'm6 6 12 12'],
};

export const AdminIcon = <M>(
  h: Html.H<M>,
  name: AdminIconName,
  className = 'size-4 shrink-0'
) =>
  h.svg
    .class(className)
    .attrs({
      'aria-hidden': 'true',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'stroke-width': '1.75',
      viewBox: '0 0 24 24',
    })
    .children(
      ICON_PATHS[name].map((d, index) =>
        h.path.key(`${name}-${String(index)}`).attr('d', d)
      )
    );

export const GoogleMark = <M>(h: Html.H<M>) =>
  h.svg
    .class('size-4 shrink-0')
    .attrs({ 'aria-hidden': 'true', viewBox: '0 0 24 24' })
    .children(
      h.path.attrs({
        d: 'M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z',
        fill: '#4285F4',
      }),
      h.path.attrs({
        d: 'M12 23c2.97 0 5.46-.98 7.28-2.65l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z',
        fill: '#34A853',
      }),
      h.path.attrs({
        d: 'M5.84 14.1a6.6 6.6 0 0 1 0-4.22V7.04H2.18a11 11 0 0 0 0 9.9l3.66-2.84Z',
        fill: '#FBBC05',
      }),
      h.path.attrs({
        d: 'M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.04l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z',
        fill: '#EA4335',
      })
    );

export type AdminButtonVariant =
  | 'primary'
  | 'outline'
  | 'destructive'
  | 'ghost';
export type AdminButtonSize = 'sm' | 'md' | 'icon';

const BUTTON_VARIANTS: Readonly<Record<AdminButtonVariant, string>> = {
  destructive:
    'border-destructive/40 bg-white text-destructive hover:border-destructive hover:bg-destructive hover:text-white',
  ghost:
    'border-transparent bg-transparent text-foreground/70 hover:bg-cream hover:text-foreground',
  outline:
    'border-border bg-white text-foreground/80 hover:border-primary-solid hover:text-primary-solid',
  primary:
    'border-primary-solid bg-primary-solid text-white hover:bg-transparent hover:text-primary-solid',
};

const BUTTON_SIZES: Readonly<Record<AdminButtonSize, string>> = {
  icon: 'size-10 p-0',
  md: 'min-h-11 px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.16em] gap-2',
  sm: 'h-9 px-3.5 text-xs font-semibold uppercase tracking-[0.14em] gap-1.5',
};

export interface AdminButtonOptions<M, C extends View.Children<M> = []> {
  readonly ariaLabel?: string;
  readonly children: C;
  readonly className?: string;
  readonly disabled?: boolean;
  readonly key?: string;
  readonly onPress?: M;
  readonly size?: AdminButtonSize;
  readonly type?: 'button' | 'submit' | 'reset';
  readonly variant?: AdminButtonVariant;
}

export const AdminButton = <M, C extends View.Children<M> = []>(
  h: Html.H<M>,
  options: AdminButtonOptions<M, C>
) => {
  const variant = options.variant ?? 'primary';
  const size = options.size ?? 'md';
  const disabled = options.disabled === true;

  const base = Button(h, {
    onPress: options.onPress,
    props: {
      disabled,
      type: options.type ?? 'button',
    },
  }).class(
    cx(
      'font-barlow inline-flex shrink-0 items-center justify-center border transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-white',
      disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer',
      BUTTON_VARIANTS[variant],
      BUTTON_SIZES[size],
      options.className
    )
  );

  const keyed = options.key === undefined ? base : base.key(options.key);
  const labelled =
    options.ariaLabel === undefined
      ? keyed
      : keyed.attr('aria-label', options.ariaLabel);

  return labelled.children(options.children);
};

export interface AdminSwitchOptions<M> {
  readonly ariaLabel: string;
  readonly checked: boolean;
  readonly disabled?: boolean;
  readonly onToggle: (checked: boolean) => M;
}

export const AdminSwitch = <M>(h: Html.H<M>, options: AdminSwitchOptions<M>) =>
  Switch(h, {
    onToggle: ({ checked }) => options.onToggle(checked),
    props: {
      checked: options.checked,
      disabled: options.disabled,
    },
    view: (parts) =>
      parts
        .root(
          h.button
            .attr('aria-label', options.ariaLabel)
            .class(
              cx(
                'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-0 p-0.5 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-white',
                parts.checked ? 'bg-primary-solid' : 'bg-cream-3',
                options.disabled === true
                  ? 'cursor-not-allowed opacity-50'
                  : 'cursor-pointer'
              )
            )
        )
        .children(
          parts.thumb(
            h.span.class(
              cx(
                'pointer-events-none block size-5 rounded-full bg-white shadow-xs transition-transform duration-200',
                parts.checked ? 'translate-x-5' : 'translate-x-0'
              )
            )
          )
        ),
  });

export const AdminSpinner = <M>(h: Html.H<M>) =>
  h.output
    .attr('aria-label', 'Chargement')
    .class(
      'border-primary/25 border-t-primary inline-block size-9 animate-spin rounded-full border-2'
    );

export interface AdminPageFrameOptions<M, C extends View.Children<M> = []> {
  readonly action?: View.Input<M>;
  readonly children: C;
  readonly description?: string;
  readonly maxWidth?: string;
  readonly title: string;
}

export const AdminPageFrame = <M, C extends View.Children<M> = []>(
  h: Html.H<M>,
  options: AdminPageFrameOptions<M, C>
) =>
  h.div
    .class(
      cx(
        'mx-auto w-full px-5 py-10 md:px-10 md:py-14',
        options.maxWidth ?? 'max-w-4xl'
      )
    )
    .children(
      h.div
        .class(
          'border-border mb-8 flex flex-wrap items-end justify-between gap-4 border-b pb-6'
        )
        .children(
          h.div
            .class('space-y-2')
            .children(
              h.h1
                .class('text-foreground font-serif text-3xl italic md:text-4xl')
                .children(options.title),
              options.description !== undefined &&
                h.p
                  .class(
                    'font-barlow text-foreground/65 max-w-2xl text-sm leading-relaxed font-light'
                  )
                  .children(options.description)
            ),
          options.action !== undefined && h.div.children(options.action)
        ),
      options.children
    );

export interface AdminConfirmDialogOptions<M> {
  readonly confirmLabel: string;
  readonly description: string;
  readonly loading: boolean;
  readonly onCancel: M;
  readonly onConfirm: M;
  readonly open: boolean;
  readonly title: string;
}

export const AdminConfirmDialog = <M>(
  h: Html.H<M>,
  options: AdminConfirmDialogOptions<M>
) =>
  options.open &&
  h.div
    .class('fixed inset-0 z-50 flex items-center justify-center p-5')
    .children(
      h.div
        .attr('aria-hidden', 'true')
        .class('absolute inset-0 bg-black/45')
        .on('click', () => (options.loading ? undefined : options.onCancel)),
      h.dialog
        .attrs({
          'aria-describedby': 'admin-confirm-dialog-description',
          'aria-labelledby': 'admin-confirm-dialog-title',
          'aria-modal': 'true',
          open: 'true',
        })
        .class(
          'border-border relative z-10 m-0 w-full max-w-md border bg-white p-6 shadow-xl'
        )
        .children(
          h.h2
            .attr('id', 'admin-confirm-dialog-title')
            .class('text-foreground font-serif text-2xl italic')
            .children(options.title),
          h.p
            .attr('id', 'admin-confirm-dialog-description')
            .class(
              'font-barlow text-foreground/75 mt-3 text-sm leading-relaxed font-light'
            )
            .children(options.description),
          h.div.class('mt-6 flex justify-end gap-3').children(
            AdminButton(h, {
              children: ['Annuler'],
              disabled: options.loading,
              onPress: options.onCancel,
              size: 'sm',
              variant: 'outline',
            }),
            AdminButton(h, {
              children: [
                options.loading ? 'Traitement…' : options.confirmLabel,
              ],
              disabled: options.loading,
              onPress: options.onConfirm,
              size: 'sm',
              variant: 'destructive',
            })
          )
        )
    );

const TOAST_TONE_BORDER: Readonly<Record<ToastItem['tone'], string>> = {
  error: 'border-destructive/40 text-destructive',
  info: 'border-border text-foreground',
  success: 'border-primary/40 text-foreground',
};

export const AdminToastStack = <M>(
  h: Html.H<M>,
  toasts: readonly ToastItem[],
  onDismiss: (id: string) => M
) =>
  toasts.length > 0 &&
  h.div
    .attrs({ 'aria-live': 'polite', role: 'status' })
    .class(
      'pointer-events-none fixed top-5 right-5 z-[60] flex w-[calc(100vw-2.5rem)] max-w-sm flex-col gap-2'
    )
    .children(
      toasts.map((toast) =>
        h.div
          .key(toast.id)
          .attrs({ role: toast.tone === 'error' ? 'alert' : undefined })
          .class(
            cx(
              'pointer-events-auto font-barlow flex items-center justify-between gap-3 border bg-white px-4 py-3 text-sm shadow-md',
              TOAST_TONE_BORDER[toast.tone]
            )
          )
          .children(
            h.span
              .class('flex items-center gap-2')
              .children(
                toast.tone === 'error'
                  ? AdminIcon(h, 'alert', 'size-4 text-destructive shrink-0')
                  : AdminIcon(h, 'check', 'size-4 text-primary shrink-0'),
                toast.message
              ),
            h.button
              .attrs({ 'aria-label': 'Fermer', type: 'button' })
              .class(
                'text-foreground/50 hover:text-foreground focus-visible:ring-ring cursor-pointer p-1 transition-colors focus-visible:ring-2 focus-visible:outline-none'
              )
              .on('click', onDismiss(toast.id))
              .children(AdminIcon(h, 'x', 'size-3.5'))
          )
      )
    );
