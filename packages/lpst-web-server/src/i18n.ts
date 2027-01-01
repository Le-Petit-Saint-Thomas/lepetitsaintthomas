export type MessageNode =
  | string
  | number
  | boolean
  | undefined
  | readonly MessageNode[]
  | { readonly [key: string]: MessageNode };

const isMessageMap = (
  value: MessageNode | undefined
): value is { readonly [key: string]: MessageNode } =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isMessageString = (value: MessageNode | undefined): value is string =>
  typeof value === 'string';

const lookupKey = (
  root: MessageNode,
  keyPath: string
): MessageNode | undefined => {
  let current: MessageNode | undefined = root;

  for (const segment of keyPath.split('.')) {
    if (!isMessageMap(current) || !Object.hasOwn(current, segment)) {
      return undefined;
    }

    current = current[segment];
  }

  return current;
};

const interpolate = (
  template: string,
  values?: Readonly<Record<string, string | number>>
): string => {
  if (values === undefined) {
    return template;
  }

  return template.replaceAll(/\{(?<key>\w+)\}/gu, (match, key: string) => {
    if (!Object.hasOwn(values, key)) {
      return match;
    }

    const replacement = values[key];

    return replacement === undefined ? match : String(replacement);
  });
};

export type Translator = (
  key: string,
  values?: Readonly<Record<string, string | number>>
) => string;

/** Creates a namespaced catalog translator supporting dot paths and `{var}` interpolation. */
export const createTranslator =
  (scope: MessageNode, namespace: string, locale: string): Translator =>
  (key, values) => {
    const value = lookupKey(scope, key);

    if (isMessageString(value)) {
      return interpolate(value, values);
    }

    throw new Error(
      `Missing translation key "${namespace}.${key}" for locale "${locale}"`
    );
  };
