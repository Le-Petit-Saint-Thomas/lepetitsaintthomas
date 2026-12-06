// Walking Make's blueprints, which are JSON trees: telling a value's kind,
// and rewriting every text in a tree.
import type { JSONValue } from '@makehq/sdk';

export type JSONObject = Partial<Readonly<Record<string, JSONValue>>>;

export const isObject = (value: JSONValue): value is JSONObject =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

export const isString = (value: JSONValue): value is string =>
  typeof value === 'string';

export const isNumber = (value: JSONValue): value is number =>
  typeof value === 'number';

/** The same tree, each text replaced by what `map` answers for it. */
export const mapStrings = (
  value: JSONValue,
  map: (text: string) => string
): JSONValue => {
  if (isString(value)) {
    return map(value);
  }

  if (Array.isArray(value)) {
    return value.map((item) => mapStrings(item, map));
  }

  if (isObject(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, mapStrings(item, map)])
    );
  }

  return value;
};
