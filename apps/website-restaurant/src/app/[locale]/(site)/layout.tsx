import { API_URL } from '@lpst/api-hooks/config';

import { AnnouncementModal } from '@/components/announcement-modal';
import { CookieConsentMount } from '@/components/cookie-consent-mount';
import { MotionProvider } from '@/components/motion/motion-provider';
import { Nav } from '@/components/nav';
import { SiteFooter } from '@/components/site-footer';
import { SmoothScrollProvider } from '@/components/smooth-scroll-provider';
import { getPublicAnnouncement } from '@/lib/public-announcement';

// Public marketing chrome: smooth scroll, fixed nav, footer, cookie consent and
// the site-wide announcement modal. The admin tree deliberately omits all of it.
const SiteLayout = async ({ children }: { children: React.ReactNode }) => {
  const announcement = await getPublicAnnouncement(API_URL);
  return (
    <MotionProvider>
      <SmoothScrollProvider>
        <AnnouncementModal announcement={announcement} />
        <Nav />
        <main>{children}</main>
        <SiteFooter />
        <CookieConsentMount />
      </SmoothScrollProvider>
    </MotionProvider>
  );
};
export default SiteLayout;
