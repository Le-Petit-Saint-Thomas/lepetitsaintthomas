import type { JsonLdData } from '@/lib/serialize-json-ld';
import { serializeJsonLd } from '@/lib/serialize-json-ld';

/**
 * Emits a JSON-LD <script> for SEO / rich results / AI search.
 * Server component — the JSON is serialized at render time.
 */
export const StructuredData = ({ data }: { data: JsonLdData }) => (
  <script
    type="application/ld+json"
    // Per Next.js JSON-LD guide: escape `<` to its unicode form so the
    // payload can't break out of the <script> tag (XSS hardening).
    dangerouslySetInnerHTML={{
      __html: serializeJsonLd(data),
    }}
  />
);
