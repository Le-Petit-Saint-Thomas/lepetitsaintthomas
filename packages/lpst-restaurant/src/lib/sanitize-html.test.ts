import { describe, expect, test } from 'vitest';

import { sanitizeAnnouncementHtml } from './sanitize-html';

describe('sanitizeAnnouncementHtml', () => {
  test('preserves safe rich formatting and adds rel on _blank links', () => {
    const html =
      '<p>Ouvert le <strong>31/12</strong> pour le retrait des <a href="/takeaway">plats à emporter</a> et <a href="https://leclosdupetitsaintthomas.com/" target="_blank">Le Clos</a>.</p><ul><li>Service <em>midi</em></li></ul>';

    expect(sanitizeAnnouncementHtml(html)).toBe(
      '<p>Ouvert le <strong>31/12</strong> pour le retrait des <a href="/takeaway">plats à emporter</a> et <a href="https://leclosdupetitsaintthomas.com/" target="_blank" rel="noopener noreferrer">Le Clos</a>.</p><ul><li>Service <em>midi</em></li></ul>'
    );
  });

  test('strips scripts, iframes, svgs, event handlers, and inline styles', () => {
    const hostile =
      '<p onclick="alert(1)" style="color:red">Bonjour</p><script>alert("xss")</script><img src=x onerror=alert(2)><iframe src="https://evil.example">fallback</iframe><svg onload="alert(3)"><script>x</script></svg>';

    expect(sanitizeAnnouncementHtml(hostile)).toBe('<p>Bonjour</p>');
  });

  test('neutralizes javascript, data, protocol-relative, backslash, and entity-obfuscated hrefs', () => {
    const cases = [
      '<a href="javascript:alert(1)">click</a>',
      '<a href="java\tscript:alert(1)">click</a>',
      '<a href="&#106;avascript:alert(1)">click</a>',
      '<a href="data:text/html,<script>alert(1)</script>">click</a>',
      '<a href="//evil.example/phish">click</a>',
      String.raw`<a href="/\evil.example/phish">click</a>`,
    ];

    for (const input of cases) {
      const output = sanitizeAnnouncementHtml(input);

      expect(output).not.toContain('href=');
      expect(output).toContain('<a>click</a>');
    }

    // Strips control characters from otherwise safe hrefs.
    expect(
      sanitizeAnnouncementHtml('<a href="https://example.com/\tpath\n">ok</a>')
    ).toBe('<a href="https://example.com/path">ok</a>');
  });

  test('escapes unmatched-quote tags, unclosed tags, and unclosed comments so raw HTML cannot bypass', () => {
    const unmatchedImg = sanitizeAnnouncementHtml(
      "<img src=x onerror=alert(1) a='>"
    );
    expect(unmatchedImg).not.toContain('<img');
    expect(unmatchedImg).toContain('&lt;img');

    const unmatchedSvg = sanitizeAnnouncementHtml(
      "<svg onload=alert(1) x='><p>hi</p>"
    );
    expect(unmatchedSvg).not.toContain('<svg');
    expect(unmatchedSvg).toContain('<p>hi</p>');

    const unclosedTag = sanitizeAnnouncementHtml('<p>ok</p><script>alert(1)');
    expect(unclosedTag).toBe('<p>ok</p>');

    const unclosedComment = sanitizeAnnouncementHtml(
      '<p>ok</p><!--<img src=x onerror=alert(1)>'
    );
    expect(unclosedComment).toBe('<p>ok</p>');
  });

  test('allows mailto, tel, and fragment hrefs and closes unclosed tags', () => {
    expect(
      sanitizeAnnouncementHtml(
        '<p>Appelez <a href="tel:+33251490599">02 51 49 05 99</a> ou <a href="mailto:contact@lepetitsaintthomas.com">mail</a><br/>'
      )
    ).toBe(
      '<p>Appelez <a href="tel:+33251490599">02 51 49 05 99</a> ou <a href="mailto:contact@lepetitsaintthomas.com">mail</a><br></p>'
    );
  });
});
