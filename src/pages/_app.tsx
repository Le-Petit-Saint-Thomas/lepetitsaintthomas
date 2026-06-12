import '@ant-design/v5-patch-for-react-19';
import 'dayjs/locale/fr';

import type { AppProps } from 'next/app';
import { useRouter } from 'next/router';
import { ConfigProvider } from 'antd';
import { CookieConsent, Seo, StructuredData } from '../components';
import frFR from 'antd/locale/fr_FR';
// Tailwind v4 source + design tokens, shared with the App Router tree. Imported
// before style.scss so the legacy (unlayered) Ant overrides keep winning.
import '../app/globals.css';
import '../styles/style.scss';
import { LPSTLayout } from '../components/layout';
import { resolveSeo } from '../config/seo';

export default function App({ Component, pageProps }: AppProps) {
  const router = useRouter();

  return (
    <ConfigProvider
      locale={frFR}
      theme={{
        token: {
          colorPrimary: '#cf6429',
        },
      }}
    >
      {/* Site-wide SEO defaults, resolved per route. */}
      <Seo {...resolveSeo(router.pathname)} />
      {/* Restaurant JSON-LD on the home page (canonical place for the
          business's LocalBusiness markup). */}
      {router.pathname === '/' && <StructuredData />}
      <LPSTLayout>
        <Component {...pageProps} />
      </LPSTLayout>
      <CookieConsent />
    </ConfigProvider>
  );
}
