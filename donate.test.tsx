import { expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MenuRow } from './meta';

it('keeps the main menu free of external payments and payment inputs', () => {
  const html = renderToStaticMarkup(<MenuRow onOpen={() => {}} />);
  expect(html).not.toContain('RANKS');
  expect(html).toContain('CREATE');
  expect(html).toContain('SHOP');
  expect(html).toContain('TROPHIES');
  expect(html).toContain('FRIENDS');
  expect(html).not.toMatch(/stripe|paypal|SUPPORT THE DOJO|<(form|input)\b/i);
});
