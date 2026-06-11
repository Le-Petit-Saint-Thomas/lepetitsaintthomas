// Enable locale for antd using Next.js
'use client';
import '@ant-design/v5-patch-for-react-19';
import 'dayjs/locale/fr';

import type { AppProps } from 'next/app';
import { ConfigProvider } from 'antd';
import { CookieConsent } from '../components';
import frFR from 'antd/locale/fr_FR';
import '../styles/style.scss';
import { LPSTLayout } from '../components/layout';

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
      <CookieConsent />
    </ConfigProvider>
  );
}
