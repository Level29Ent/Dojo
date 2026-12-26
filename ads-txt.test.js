import { expect, it } from 'vitest';
import { existsSync } from 'node:fs';

it('does not publish an advertising seller record', () => {
  expect(existsSync(new URL('./public/ads.txt', import.meta.url))).toBe(false);
});
