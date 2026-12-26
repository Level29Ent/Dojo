import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');

it('contains no advertising or analytics scripts', () => {
  expect(html).not.toMatch(/adsbygoogle|googlesyndication|googletagmanager|google-adsense|dataLayer/i);
});

it('loads only the bundled application script', () => {
  const scripts = html.match(/<script\b[^>]*>/gi) ?? [];
  expect(scripts).toEqual(['<script type="module" src="/main.tsx">']);
});

it('uses the full mobile viewport and prefers landscape', () => {
  expect(html).toContain('viewport-fit=cover');
  expect(html).toContain('<meta name="screen-orientation" content="landscape" />');
});
