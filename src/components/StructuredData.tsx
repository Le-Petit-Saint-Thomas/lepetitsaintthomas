/**
 * Emits a JSON-LD <script> for SEO / rich results / AI search.
 * Server component — the JSON is serialized at render time.
 */
export function StructuredData({ data }: { data: object | object[] }) {
  return (
    <script
      type="application/ld+json"
      // Per Next.js JSON-LD guide: escape `<` to its unicode form so the
      // payload can't break out of the <script> tag (XSS hardening).
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}
