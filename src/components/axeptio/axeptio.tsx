import { FC, useEffect } from 'react';

export const Axeptio: FC = () => {
  useEffect(() => {
    const el = document.createElement('script');
    el.setAttribute('src', 'https://static.axept.io/sdk.js');
    el.setAttribute('type', 'text/javascript');
    el.setAttribute('async', 'true');
    el.setAttribute('data-id', '639d96b758145a9af4110b74');
    if (document.body !== null) {
      document.body.appendChild(el);
    }
  }, []);

  return null;
};
