import type { Html } from 'effect/ui/html';

import { AdminButton, AdminSpinner, GoogleMark } from '../ui/Primitives.ts';

export interface LoginViewOptions<M> {
  readonly authFailed: boolean;
  readonly googleSigningIn: boolean;
  readonly isLoading: boolean;
  readonly onSignInWithGoogle: M;
  readonly onSignInWithPasskey: M;
  readonly passkeySigningIn: boolean;
  readonly passkeyState: 'idle' | 'added' | 'failed';
}

export const LoginView = <M>(h: Html.H<M>, options: LoginViewOptions<M>) => {
  if (options.isLoading) {
    return h.main
      .class('flex min-h-screen items-center justify-center bg-cream')
      .children(AdminSpinner(h));
  }

  const signingIn = options.googleSigningIn || options.passkeySigningIn;

  return h.main
    .class('flex min-h-screen items-center justify-center bg-cream px-5 py-16')
    .children(
      h.div
        .class(
          'border-border w-full max-w-md border bg-white p-6 text-center shadow-xs sm:p-10'
        )
        .children(
          h.div.class('mb-6 flex justify-center').children(
            h.img
              .attrs({
                alt: 'Le Petit Saint Thomas',
                height: '36',
                src: '/logos/logo-orange.svg',
                width: '144',
              })
              .class('h-8 w-auto')
          ),
          h.h1
            .class('text-foreground font-serif text-3xl italic')
            .children('Administration'),
          options.authFailed &&
            h.p
              .attr('role', 'alert')
              .class(
                'border-destructive/30 bg-destructive/5 font-barlow text-destructive mt-4 border px-4 py-3 text-sm'
              )
              .children(
                'Authentification échouée. Seules les adresses email @lepetitsaintthomas.com sont autorisées.'
              ),
          h.p
            .class(
              'font-barlow text-foreground/70 mt-4 text-sm leading-relaxed font-light'
            )
            .children(
              "Connectez-vous avec votre compte Google @lepetitsaintthomas.com pour accéder au panneau d'administration."
            ),
          h.div.class('mt-6 flex flex-col gap-3').children(
            AdminButton(h, {
              children: [
                GoogleMark(h),
                options.googleSigningIn
                  ? 'Connexion…'
                  : 'Se connecter avec Google',
              ],
              className: 'w-full',
              disabled: signingIn,
              onPress: options.onSignInWithGoogle,
              variant: 'primary',
            }),
            AdminButton(h, {
              children: [
                options.passkeySigningIn
                  ? 'Vérification…'
                  : "Utiliser une clé d'accès",
              ],
              className: 'w-full',
              disabled: signingIn,
              onPress: options.onSignInWithPasskey,
              variant: 'outline',
            })
          ),
          options.passkeyState === 'failed' &&
            h.p
              .attr('aria-live', 'polite')
              .class('font-barlow text-destructive mt-3 text-sm')
              .children(
                "La connexion par clé d'accès a échoué. Connectez-vous avec Google, puis enregistrez une clé sur cet appareil."
              )
        )
    );
};
