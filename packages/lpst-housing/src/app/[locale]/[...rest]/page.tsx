import { notFound } from 'next/navigation';

// Catch-all for unmatched paths under a locale. Funnels them into the locale
// segment so the localized not-found.tsx renders (next-intl pattern) instead
// of the framework's default, unlocalized 404.
const CatchAll = () => {
  notFound();
};

export default CatchAll;
