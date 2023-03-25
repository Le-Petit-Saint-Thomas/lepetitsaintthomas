import React from 'react';
import type { AppProps } from 'next/app';
import { ConfigProvider } from 'antd';
import { Axeptio, LPSTLayout } from '../components';
import '../styles/style.scss';

export default function App({ Component, pageProps }: AppProps) {
  return (
    <ConfigProvider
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
