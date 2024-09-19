// Enable locale for antd using Next.js
'use client';
import 'dayjs/locale/fr';

import type { AppProps } from 'next/app';
import { ConfigProvider } from 'antd';
import { Axeptio, GoogleAnalytics } from '../components';
import frFR from 'antd/locale/fr_FR';
import '../styles/style.scss';
import dynamic from 'next/dynamic';
import { LCSTLayoutProps } from '../components/layout/layout';
import Script from 'next/script';

// https://github.com/ant-design/ant-design/issues/35351
const LCSTDynamicLayout = dynamic<LCSTLayoutProps>(
  () => import('../components/layout').then((mod) => mod.LCSTLayout),
  { ssr: false },
);

export default function App({ Component, pageProps }: AppProps) {
  return (
    <ConfigProvider
      locale={frFR}
      theme={{
        token: {
          colorPrimary: '#D0C4B8',
        },
      }}
    >
      <LCSTDynamicLayout>
        <Component {...pageProps} />
      </LCSTDynamicLayout>
      <GoogleAnalytics />
      {/* <Axeptio /> */}
    </ConfigProvider>
  );
}
