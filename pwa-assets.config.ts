import { defineConfig, minimal2023Preset as preset } from '@vite-pwa/assets-generator/config';

// Generates every icon the PWA needs from public/logo.svg:  npm run icons
export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...preset,
    maskable: { ...preset.maskable, padding: 0.32, resizeOptions: { background: '#000000' } },
    apple: { ...preset.apple, padding: 0.24, resizeOptions: { background: '#000000' } },
  },
  images: ['public/logo.svg'],
});
