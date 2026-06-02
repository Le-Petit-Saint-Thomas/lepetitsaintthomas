/**
 * Emits a JSON-LD <script> for SEO / rich results / AI search.
 * Server component — the JSON is serialized at render time.
 */
export function StructuredData({ data }: { data: object | object[] }) {
  return (
    <script
      type="application/ld+json"
      // JSON.stringify output is safe inside a JSON-LD script tag.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}
