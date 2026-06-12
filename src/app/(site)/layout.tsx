import { Nav } from "@/components/Nav";
import { SiteFooter } from "@/components/SiteFooter";
import { SmoothScrollProvider } from "@/components/SmoothScrollProvider";
import { CookieConsentMount } from "@/components/CookieConsentMount";
import { AnnouncementModal } from "@/components/AnnouncementModal";

// Public marketing chrome: smooth scroll, fixed nav, footer, cookie consent and
// the site-wide announcement modal. The admin tree deliberately omits all of it.
export default function SiteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SmoothScrollProvider>
      <Nav />
      <main>{children}</main>
      <SiteFooter />
      <CookieConsentMount />
      <AnnouncementModal />
    </SmoothScrollProvider>
  );
}
