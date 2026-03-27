// Enable locale for antd using Next.js
'use client';
import 'dayjs/locale/fr';

import type { AppProps } from 'next/app';
import { ConfigProvider } from 'antd';
//import { GoogleAnalytics } from '../components';
import frFR from 'antd/locale/fr_FR';
import '../styles/tailwind.css';
import '../styles/style.scss';
import { LCSTLayout } from '../components/layout';

export default function App({ Component, pageProps }: AppProps) {
  return (
    <ConfigProvider
      locale={frFR}
      theme={{
        token: {
          colorPrimary: '#D0C4B8',
        },
        components: {
          Layout: {
            headerBg: '#D0C4B8',
            headerPadding: 0,
            footerBg: 'transparent',
            footerPadding: 0,
          },
          Menu: {
            horizontalItemSelectedColor: '#fff',
            horizontalItemHoverColor: '#fff',
            itemColor: '#fff',
            itemBg: '#D0C4B8',
            horizontalItemSelectedBg: 'transparent',
            horizontalItemHoverBg: 'transparent',
            subMenuItemBg: '#D0C4B8',
            popupBg: '#D0C4B8',
            itemSelectedColor: '#fff',
            itemHoverColor: '#fff',
          },
        },
      }}
    >
      <LCSTLayout>
        <Component {...pageProps} />
      </LCSTLayout>
      {/* <GoogleAnalytics /> */}
      {/* <Axeptio /> */}
    </ConfigProvider>
  );
}
