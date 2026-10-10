'use client';

import { LazyMotion } from 'framer-motion';
import type { ReactNode } from 'react';

const loadFeatures = async () => {
  // React can flush effects before paint; animation features are only needed
  // after the server-rendered hero and announcement have reached the screen.
  // oxlint-disable-next-line promise/avoid-new -- requestAnimationFrame only provides a callback API.
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
  const { default: features } = await import('./features');
  return features;
};

/** Load animation features after rendering the site's initial HTML. */
export const MotionProvider = ({ children }: { children: ReactNode }) => (
  <LazyMotion features={loadFeatures} strict>
    {children}
  </LazyMotion>
);
