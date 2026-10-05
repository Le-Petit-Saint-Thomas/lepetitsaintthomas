import { getObjectKeyFromUrl } from '@infrastructure/storage/object-key';
import { describe, expect, it } from '@jest/globals';

const options = {
  legacyS3Bucket: 'lpst-menus',
  publicBaseUrl: 'https://assets.lepetitsaintthomas.com',
};

describe('getObjectKeyFromUrl', () => {
  it.each([
    ['https://assets.lepetitsaintthomas.com/menus/menu%20%C3%A9t%C3%A9.pdf', 'menus/menu été.pdf'],
    ['https://assets.lepetitsaintthomas.com/menus/literal%2520.pdf', 'menus/literal%20.pdf'],
    [
      'https://assets.lepetitsaintthomas.com/menus/menu%23one%3Ftwo.pdf?download=1#view',
      'menus/menu#one?two.pdf',
    ],
    [
      'https://lpst-menus.s3.eu-west-2.amazonaws.com/menus/menu%20%C3%A9t%C3%A9.pdf',
      'menus/menu été.pdf',
    ],
    ['https://lpst-menus.s3.amazonaws.com/menus/menu.pdf', 'menus/menu.pdf'],
    ['https://lpst-menus.s3-eu-west-2.amazonaws.com/menus/menu.pdf', 'menus/menu.pdf'],
  ])('extracts the exact decoded key from approved URL %s', (url, key) => {
    expect(getObjectKeyFromUrl(url, options)).toBe(key);
  });

  it('normalizes a trailing slash on the public base and respects its path prefix', () => {
    const prefixed = { ...options, publicBaseUrl: 'https://assets.lepetitsaintthomas.com/files/' };
    expect(
      getObjectKeyFromUrl('https://assets.lepetitsaintthomas.com/files/menus/menu.pdf', prefixed)
    ).toBe('menus/menu.pdf');
    expect(
      getObjectKeyFromUrl('https://assets.lepetitsaintthomas.com/files-other/menu.pdf', prefixed)
    ).toBeUndefined();
    expect(
      getObjectKeyFromUrl('https://assets.lepetitsaintthomas.com/menus/menu.pdf', prefixed)
    ).toBeUndefined();
  });

  it('extracts legacy keys while no public base is configured', () => {
    expect(
      getObjectKeyFromUrl('https://lpst-menus.s3.eu-west-2.amazonaws.com/menus/menu.pdf', {
        legacyS3Bucket: 'lpst-menus',
      })
    ).toBe('menus/menu.pdf');
  });

  it.each([
    '',
    'not a URL',
    '/menus/menu.pdf',
    'https://assets.lepetitsaintthomas.com/',
    'https://assets.lepetitsaintthomas.com',
    'https://assets.lepetitsaintthomas.com/%ZZ',
    'https://assets.lepetitsaintthomas.com/%C3',
    'https://other.example/menus/menu.pdf',
    'https://assets.lepetitsaintthomas.com.evil.example/menus/menu.pdf',
    'https://assets.lepetitsaintthomas.com:444/menus/menu.pdf',
    'https://assets.lepetitsaintthomas.com@other.example/menu.pdf',
    'https://user:password@assets.lepetitsaintthomas.com/menu.pdf',
    'http://assets.lepetitsaintthomas.com/menu.pdf',
    'ftp://lpst-menus.s3.eu-west-2.amazonaws.com/menu.pdf',
    'https://other-bucket.s3.eu-west-2.amazonaws.com/menu.pdf',
    'https://lpst-menus.s3.eu-west-2.amazonaws.com.evil.example/menu.pdf',
    'https://lpst-menus.s3-website.eu-west-2.amazonaws.com/menu.pdf',
    'https://lpst-menus.s3.eu-west-2.amazonaws.com/',
    'https://assets.lepetitsaintthomas.com/menus/../menu.pdf',
    'https://assets.lepetitsaintthomas.com/menus/%2e%2e/menu.pdf',
    'https://assets.lepetitsaintthomas.com/menus\\menu.pdf',
  ])('never derives a deletion key from invalid or foreign URL %s', (url) => {
    expect(getObjectKeyFromUrl(url, options)).toBeUndefined();
  });

  it('does not approve an origin when neither storage base nor legacy bucket is configured', () => {
    expect(
      getObjectKeyFromUrl('https://assets.lepetitsaintthomas.com/menu.pdf', {})
    ).toBeUndefined();
  });
});
