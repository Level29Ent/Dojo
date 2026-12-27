// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

const mocks = vi.hoisted(() => ({
  listeners: new Map<string, (event?: any) => void>(),
  minimizeApp: vi.fn(async () => {}),
}));
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android' },
}));
vi.mock('@capacitor/app', () => ({
  App: {
    addListener: vi.fn(async (name: string, fn: (event?: any) => void) => {
      mocks.listeners.set(name, fn);
      return { remove: async () => { mocks.listeners.delete(name); } };
    }),
    minimizeApp: mocks.minimizeApp,
  },
}));

import { App } from './main-app';
import { CREDIT } from './mobile-info';
import { enterForeground, isBackground, registerAudio } from './mobile-lifecycle';

let root: Root | undefined;
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => {
  localStorage.clear();
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 844 });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 390 });
});
afterEach(async () => {
  if (root) await act(() => root!.unmount());
  root = undefined;
  enterForeground();
  document.body.innerHTML = '';
  mocks.listeners.clear();
  vi.clearAllMocks();
});

async function mount() {
  const el = document.createElement('div');
  document.body.append(el);
  root = createRoot(el);
  await act(() => root!.render(<App />));
}
function button(text: string) {
  return [...document.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent?.trim() === text);
}
async function click(text: string) {
  const b = button(text);
  expect(b, text).toBeDefined();
  await act(() => b!.click());
}
async function emit(name: string, event?: unknown) {
  await act(async () => { mocks.listeners.get(name)?.(event); });
}

it('shows creator credit and opens privacy and support from the main menu', async () => {
  await mount();
  expect(document.body.textContent).toContain(CREDIT);
  await click('PRIVACY POLICY & SUPPORT');
  const dialog = document.querySelector('[role="dialog"]');
  expect(dialog?.textContent).toContain('Solo modes in Dojo of the Three Hands play fully offline');
  expect(dialog?.textContent).toContain('stored only on this device');
  expect(dialog?.querySelector('a')?.getAttribute('href')).toBe('mailto:admin@level29ent.com');
  await emit('backButton');
  expect(document.querySelector('.mobile-info-dialog')).toBeNull();
  expect(mocks.minimizeApp).not.toHaveBeenCalled();
});

it('navigates back through menus and minimizes only from the main menu', async () => {
  await mount();
  await click('AUDIO SETTINGS');
  expect(document.querySelector('[aria-label="Audio settings"]')).not.toBeNull();
  await emit('backButton');
  expect(document.querySelector('[aria-label="Audio settings"]')).toBeNull();
  await click('TREE POT CHALLENGE');
  await emit('backButton');
  expect(document.querySelector('[aria-label="Dojo main menu"]')).not.toBeNull();
  expect(mocks.minimizeApp).not.toHaveBeenCalled();
  // Dismiss the initial daily-login notice before leaving the main menu.
  await emit('backButton');
  expect(mocks.minimizeApp).not.toHaveBeenCalled();
  await emit('backButton');
  expect(mocks.minimizeApp).toHaveBeenCalledTimes(1);
});

it('suspends audio and pauses the game when the native app backgrounds', async () => {
  await mount();
  const audio = {
    state: 'running',
    suspend: vi.fn(async () => {}),
    resume: vi.fn(async () => {}),
  };
  registerAudio(audio as unknown as AudioContext);
  const paused = vi.fn();
  document.addEventListener('dojo:background', paused);
  await click('TREE POT CHALLENGE');
  await emit('appStateChange', { isActive: false });
  expect(isBackground()).toBe(true);
  expect(audio.suspend).toHaveBeenCalledTimes(1);
  expect(paused).toHaveBeenCalledTimes(1);
  await emit('appStateChange', { isActive: true });
  expect(isBackground()).toBe(false);
  expect(audio.resume).toHaveBeenCalledTimes(1);
  document.removeEventListener('dojo:background', paused);
});

it('asks mobile players to rotate when the device is in portrait', async () => {
  await mount();
  expect(document.querySelector('.orientation-notice')).toBeNull();
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 844 });
  await act(() => { window.dispatchEvent(new Event('resize')); });
  expect(document.querySelector('.orientation-notice')).not.toBeNull();
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 844 });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 390 });
  await act(() => { window.dispatchEvent(new Event('resize')); });
  expect(document.querySelector('.orientation-notice')).toBeNull();
});
