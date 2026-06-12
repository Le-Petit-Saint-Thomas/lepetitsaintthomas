import { FC } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import {
  DEFAULT_DESCRIPTION,
  DEFAULT_OG_IMAGE,
  DEFAULT_TITLE,
  SITE_NAME,
  toAbsoluteUrl,
} from '../../config/site';

export type SeoProps = {
  /** Page-specific title. Combined with the site name. Omit on the home page. */
  title?: string;
  description?: string;
  /** Social-share image (relative path resolved against the site URL). */
  image?: string;
  type?: 'website' | 'article';
  /** Set on private pages (e.g. admin) to keep them out of search engines. */
  noindex?: boolean;
};

export const Seo: FC<SeoProps> = ({
  title,
  description = DEFAULT_DESCRIPTION,
  image = DEFAULT_OG_IMAGE,
  type = 'website',
  noindex = false,
}) => {
  const router = useRouter();

  const fullTitle = title ? `${title} | ${SITE_NAME}` : DEFAULT_TITLE;
  // Strip the query string so paginated/filtered URLs share one canonical.
  const canonical = toAbsoluteUrl(router.asPath.split(/[?#]/)[0]);
  const ogImage = toAbsoluteUrl(image);

  return (
    <Head>
      <title>{fullTitle}</title>
      <meta name="description" content={description} />
      <link rel="canonical" href={canonical} />
      {noindex && <meta name="robots" content="noindex, nofollow" />}

      {/* Icons & browser theming */}
      <link rel="icon" href="/favicon.ico" sizes="any" />
      <meta name="theme-color" content="#cf6429" />

      {/* Open Graph */}
      <meta property="og:type" content={type} />
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:locale" content="fr_FR" />
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={description} />
      <meta property="og:url" content={canonical} />
      <meta property="og:image" content={ogImage} />
      <meta property="og:image:alt" content={SITE_NAME} />

      {/* Twitter */}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={ogImage} />
    </Head>
  );
};
