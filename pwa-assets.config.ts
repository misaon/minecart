import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

const SKY_BLUE = '#58c4f5';

export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    maskable: {
      ...minimal2023Preset.maskable,
      resizeOptions: { background: SKY_BLUE, fit: 'contain' },
    },
    apple: {
      ...minimal2023Preset.apple,
      resizeOptions: { background: SKY_BLUE, fit: 'contain' },
    },
  },
  images: ['public/favicon.svg'],
});
