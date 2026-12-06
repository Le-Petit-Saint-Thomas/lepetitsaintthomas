export type JsonLdValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | JsonLdNode
  | JsonLdValue[];

export interface JsonLdNode {
  [key: string]: JsonLdValue;
}

export type JsonLdData = JsonLdNode | JsonLdNode[];

/** Escape script-closing markup while retaining valid JSON-LD text. */
export const serializeJsonLd = (data: JsonLdData): string =>
  JSON.stringify(data).replaceAll('<', '\\u003c');
