import type { JsonLdData } from '@/lib/serialize-json-ld';
import { serializeJsonLd } from '@/lib/serialize-json-ld';

// Renders one or more schema.org nodes as <script type="application/ld+json">.
// Server component — the JSON is serialized at render time, no client cost.
export const JsonLd = ({ data }: { data: JsonLdData }) => {
  const nodes = Array.isArray(data) ? data : [data];

  return (
    <>
      {nodes.map((node, i) => (
        <script
          key={i}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(node) }}
        />
      ))}
    </>
  );
};
