import { defineConfig } from '@vite-pwa/assets-generator/config'

const INDIGO = '#4338CA'

// One SVG -> 192/512 "any", 512 maskable, 180 apple-touch-icon. All opaque indigo.
export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    transparent: {
      sizes: [192, 512],
      favicons: [],
      padding: 0,
      resizeOptions: { background: INDIGO, fit: 'contain' },
    },
    maskable: {
      sizes: [512],
      padding: 0.2,
      resizeOptions: { background: INDIGO, fit: 'contain' },
    },
    apple: {
      sizes: [180],
      padding: 0,
      resizeOptions: { background: INDIGO, fit: 'contain' },
    },
  },
  images: ['public/icon.svg'],
})
