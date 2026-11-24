// Enforces FR/EN key parity across the base catalogs and every namespace.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { expect, test } from 'vitest';

const messagesDir = fileURLToPath(new URL('../../messages/', import.meta.url));

const isMessageValue = (value: unknown): value is MessageValue => {
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return true;
  }

  if (Array.isArray(value)) {
    return value.every(isMessageValue);
  }

  return (
    typeof value === 'object' && Object.values(value).every(isMessageValue)
  );
};

const isMessageObject = (value: MessageValue): value is MessageObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const read = (p: string): MessageObject => {
  const value: unknown = JSON.parse(fs.readFileSync(p, 'utf-8'));

  if (!isMessageValue(value) || !isMessageObject(value)) {
    throw new Error(`Expected a message object in ${p}`);
  }

  return value;
};

type MessageValue =
  | string
  | number
  | boolean
  | null
  | MessageObject
  | MessageValue[];

interface MessageObject {
  [key: string]: MessageValue;
}

const keysOf = (obj: MessageObject, prefix = ''): string[] => {
  const out: string[] = [];

  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;

    if (isMessageObject(v)) {
      out.push(...keysOf(v, key));
    } else {
      out.push(key);
    }
  }

  return out.toSorted();
};

const compare = (label: string, frObj: MessageObject, enObj: MessageObject) => {
  const fk = keysOf(frObj);
  const ek = keysOf(enObj);
  const missingEn = fk.filter((k) => !ek.includes(k));
  const missingFr = ek.filter((k) => !fk.includes(k));
  expect(
    missingEn,
    `[${label}] keys in fr missing from en: ${missingEn.join(', ')}`
  ).toEqual([]);
  expect(
    missingFr,
    `[${label}] keys in en missing from fr: ${missingFr.join(', ')}`
  ).toEqual([]);
};

test('FR/EN base catalogs have the same message keys', () => {
  expect.assertions(2);
  compare(
    'base',
    read(path.join(messagesDir, 'fr.json')),
    read(path.join(messagesDir, 'en.json'))
  );
});

for (const file of fs
  .readdirSync(path.join(messagesDir, 'fr'))
  .filter((f) => f.endsWith('.json'))) {
  test(`FR/EN namespace ${file} has the same message keys`, () => {
    expect.assertions(3);
    const enPath = path.join(messagesDir, 'en', file);
    expect(
      fs.existsSync(enPath),
      `namespace ${file} exists in fr but not en`
    ).toBe(true);
    compare(file, read(path.join(messagesDir, 'fr', file)), read(enPath));
  });
}
