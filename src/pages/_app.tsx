import '../styles/globals.css';
import React from 'react';
import type { AppProps } from 'next/app';
import { ConfigProvider } from 'antd';
import { LPSTLayout } from '../components';

export default function App({ Component, pageProps }: AppProps) {
  return (
    <ConfigProvider
      theme={{
        token: {
          colorPrimary: '#c2693b',
          fontFamily: 'Sorts Mill Goudy, sans-serif',
        },
      }}
    >
      <LPSTLayout>
        <Component {...pageProps} />
      </LPSTLayout>
    </ConfigProvider>
  );
}
