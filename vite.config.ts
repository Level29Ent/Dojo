import { defineConfig } from 'vite';

// itch.io serves uploaded games from a subdirectory, so use relative paths.
export default defineConfig({
  base: './',
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'react-vendor', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 20 },
            { name: 'zod-vendor', test: /node_modules[\\/]zod[\\/]/, priority: 20 },
            { name: 'capacitor-vendor', test: /node_modules[\\/]@capacitor[\\/]/, priority: 20 },
          ],
        },
      },
    },
  },
  test: { setupFiles: ['./test-setup.ts'] },
} as import('vite').UserConfig);
