import { AnnouncementModal } from '@/components/announcement-modal';
import { CookieConsentMount } from '@/components/cookie-consent-mount';
import { Nav } from '@/components/nav';
import { SiteFooter } from '@/components/site-footer';
import { SmoothScrollProvider } from '@/components/smooth-scroll-provider';

// Public marketing chrome: smooth scroll, fixed nav, footer, cookie consent and
// the site-wide announcement modal. The admin tree deliberately omits all of it.
const SiteLayout = ({ children }: { children: React.ReactNode }) => (
  <SmoothScrollProvider>
    <Nav />
    <main>{children}</main>
    <SiteFooter />
    <CookieConsentMount />
    <AnnouncementModal />
  </SmoothScrollProvider>
);

export default SiteLayout;
