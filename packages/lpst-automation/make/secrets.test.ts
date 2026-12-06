// Nothing this package commits or sends to Make holds a secret or a
// customer's data: credentials stay in Make (connections, the keychain),
// and the only addresses are the restaurant's own.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import type { JSONValue } from '@makehq/sdk';
import { describe, expect, it } from 'vitest';

import { compile } from './compile.ts';
import { isObject, isString } from './json.ts';
import { scenarios } from './scenarios/index.ts';

const PACKAGE = path.join(import.meta.dirname, '..');

const filesIn = (directory: string): string[] =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) {
      return [];
    }

    const file = path.join(directory, entry.name);

    return entry.isDirectory() ? filesIn(file) : [file];
  });

// This file names what it looks for, so it is not searched itself.
const committed = filesIn(PACKAGE).filter(
  (file) => file !== import.meta.filename
);

const SECRET_LOOKING = [
  /x-api-key/iu,
  /\bbearer\s+\S/iu,
  /authorization:/iu,
  /GIFT_CARD_API_KEY\s*[:=]\s*\S/u,
  /MAKE_API_TOKEN\s*[:=]\s*[\w-]{8,}/u,
  // A Make API token is a UUID.
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/iu,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/u,
];

const ALLOWED_ADDRESSES = new Set([
  'admin@lepetitsaintthomas.com',
  'contact@lepetitsaintthomas.com',
]);

const ADDRESS = /[\w%+.-]+@[\w-]+(?:\.[\w-]+)+/gu;

/** Every text in a tree, with the key it sits under. */
const entries = (value: JSONValue, key = ''): [string, string][] => {
  if (isString(value)) {
    return [[key, value]];
  }

  if (Array.isArray(value)) {
    return value.flatMap((item) => entries(item, key));
  }

  if (isObject(value)) {
    return Object.entries(value).flatMap(([name, item]) => entries(item, name));
  }

  return [];
};

describe.each(Object.entries(scenarios))(
  'the %s blueprint',
  (_name, scenario) => {
    const blueprint = compile(scenario);
    const texts = entries(blueprint);

    it('holds nothing that looks like a credential', () => {
      for (const [, text] of texts) {
        for (const pattern of SECRET_LOOKING) {
          expect(text).not.toMatch(pattern);
        }
      }
    });

    it('has no text under a key named like a credential', () => {
      const credentialKeys = texts.filter(
        ([key, text]) =>
          /api.?key|token|secret|password|authori[sz]ation/iu.test(key) &&
          text !== ''
      );

      expect(credentialKeys).toStrictEqual([]);
    });

    it('sets no HTTP header by hand: authenticated calls go through a keychain', () => {
      const calls = blueprint.flow.filter(
        (node) => node.module === 'http:MakeRequest'
      );

      for (const node of calls) {
        expect(node.mapper?.['headers'] ?? []).toStrictEqual([]);
        expect(
          ['noAuth', 'apiKey'].some(
            (allowed) => allowed === node.parameters?.['authenticationType']
          )
        ).toBe(true);
      }
    });
  }
);

it('calls the gift-card API with the key from Make’s keychain', () => {
  const card = compile(scenarios['gift-cards']).flow.find(
    (node) =>
      node.mapper?.['url'] === 'https://api.lepetitsaintthomas.com/gift-card'
  );

  expect(card?.parameters).toMatchObject({ authenticationType: 'apiKey' });
  expect(card?.parameters?.['apiKeyKeychain']).toBeTypeOf('number');
});

describe('the committed files', () => {
  it('are searched', () => {
    expect(committed.map((file) => path.relative(PACKAGE, file))).toContain(
      path.join('make', 'scenarios', 'gift-cards', 'live.fixture.json')
    );
  });

  it.each(committed.map((file) => [path.relative(PACKAGE, file), file]))(
    '%s holds nothing that looks like a credential',
    (_name, file) => {
      const text = readFileSync(file, 'utf-8');

      for (const pattern of SECRET_LOOKING) {
        expect(text).not.toMatch(pattern);
      }
    }
  );

  it.each(committed.map((file) => [path.relative(PACKAGE, file), file]))(
    '%s names no address but the restaurant’s own',
    (_name, file) => {
      const addresses = readFileSync(file, 'utf-8').match(ADDRESS) ?? [];

      expect(
        addresses.filter((address) => !ALLOWED_ADDRESSES.has(address))
      ).toStrictEqual([]);
    }
  );

  it('hold no editor samples', () => {
    for (const file of committed) {
      expect(readFileSync(file, 'utf-8')).not.toMatch(/"samples"\s*:/u);
    }
  });
});
