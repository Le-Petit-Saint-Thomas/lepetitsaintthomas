// Enable locale for antd using Next.js
'use client';
import 'dayjs/locale/fr';

import type { AppProps } from 'next/app';
import { ConfigProvider } from 'antd';
import { Axeptio, GoogleAnalytics } from '../components';
import frFR from 'antd/locale/fr_FR';
import '../styles/style.scss';
import dynamic from 'next/dynamic';
import { LPSTLayoutProps } from '../components/layout/layout';

// https://github.com/ant-design/ant-design/issues/35351
const LPSTDynamicLayout = dynamic<LPSTLayoutProps>(
  () => import('../components/layout').then((mod) => mod.LPSTLayout),
  { ssr: false },
);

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
      <LPSTDynamicLayout>
        <Component {...pageProps} />
      </LPSTDynamicLayout>
      <GoogleAnalytics />
      <Axeptio />
    </ConfigProvider>
  );
}
