import { localizedUrl } from '@/config/seo';
import { SITE_NAME } from '@/config/site';
import { breadcrumbSchema } from '@/lib/structured-data';

import { JsonLd } from './json-ld';

// Emits BreadcrumbList JSON-LD (Home › …current page) for rich-result eligibility.
// `items` are the trail after Home; each `path` is the un-prefixed route and is
// localised to absolute URLs for the active locale.
export const Breadcrumbs = ({
  locale,
  items,
}: {
  locale: string;
  items: { name: string; path: string }[];
}) => {
  const trail = [{ name: SITE_NAME, path: '/' }, ...items];

  return (
    <JsonLd
      data={breadcrumbSchema(
        trail.map((c) => ({ name: c.name, url: localizedUrl(locale, c.path) }))
      )}
    />
  );
};
