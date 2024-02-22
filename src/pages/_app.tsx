// Enable locale for antd using Next.js
'use client';
import 'dayjs/locale/fr';

import React from 'react';
import type { AppProps } from 'next/app';
import { ConfigProvider } from 'antd';
import { Axeptio, LPSTLayout } from '../components';
import frFR from 'antd/locale/fr_FR';
import '../styles/style.scss';

export default function App({ Component, pageProps }: AppProps) {
  return (
    <ConfigProvider
      locale={frFR}
      theme={{
        token: {
          colorPrimary: '#cf6429',
        },
      }}
    >
      <LPSTLayout>
        <Component {...pageProps} />
      </LPSTLayout>
      <Axeptio />
    </ConfigProvider>
  );
}
