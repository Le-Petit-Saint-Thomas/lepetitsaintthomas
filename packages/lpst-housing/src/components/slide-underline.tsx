import type { ReactNode } from 'react';

export const SlideUnderline = ({
  children,
}: {
  readonly children: ReactNode;
}) => (
  <span className="lpst-slide-underline">
    {children}
    <span aria-hidden className="lpst-slide-underline__track">
      <span className="lpst-slide-underline__bar" />
    </span>
  </span>
);

export const MxpSlideUnderline = ({
  children,
}: {
  readonly children: ReactNode;
}) => (
  <span className="lpst-mxp-underline">
    {children}
    <span aria-hidden className="lpst-mxp-underline__default-track">
      <span className="lpst-mxp-underline__default-bar" />
    </span>
    <span aria-hidden className="lpst-mxp-underline__hover-track">
      <span className="lpst-mxp-underline__hover-bar" />
    </span>
  </span>
);
