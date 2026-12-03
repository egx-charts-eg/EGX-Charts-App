import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
export default defineConfig({
  base: './',
  plugins: [react(), VitePWA({
    registerType: 'autoUpdate',
    workbox: { cacheId: 'egx-' + Date.now().toString(36), cleanupOutdatedCaches: true, navigateFallback: null, skipWaiting: true, clientsClaim: true, globPatterns: ['**/*.{js,css,svg,png,webp,webmanifest}'], maximumFileSizeToCacheInBytes: 3000000, runtimeCaching: [{ urlPattern: ({ request }: { request: Request }) => request.mode === 'navigate', handler: 'NetworkFirst', options: { cacheName: 'pages', networkTimeoutSeconds: 3 } }, { urlPattern: /data\/.*\.json$/, handler: 'NetworkFirst', options: { cacheName: 'data', networkTimeoutSeconds: 4 } }] },
    manifest: { name: 'TradinGo EGX Charts', short_name: 'EGX Charts', description: 'البورصة المصرية: أسعار، فرص، قائمة مراقبة', lang: 'ar', dir: 'rtl', theme_color: '#0f766e', background_color: '#0b1220', display: 'standalone', start_url: './',
      icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }] },
  })],
})
