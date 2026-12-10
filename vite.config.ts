import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
export default defineConfig({
  base: './',
  plugins: [react(), VitePWA({
    registerType: 'autoUpdate',
    // A tab that was open across a deploy must keep rendering: a fresh navigation gets the new index.html from the network
// (3s timeout, then the cached shell), and a hashed bundle from the previous deploy stays available in its own cache for
// a month instead of being purged the moment the new worker activates. That purge was the measured blank: an open tab
// holding an old index.html asked for a bundle the deploy had already removed, got a 404, and mounted nothing until the
// update reloaded it. Main, 2026-12-10 18:00.
    workbox: { cacheId: 'egx-' + Date.now().toString(36), cleanupOutdatedCaches: false, navigateFallback: null, skipWaiting: true, clientsClaim: true, globPatterns: ['**/*.{js,css,svg,png,webp,webmanifest}'], maximumFileSizeToCacheInBytes: 3000000, runtimeCaching: [{ urlPattern: ({ request }: { request: Request }) => request.mode === 'navigate', handler: 'NetworkFirst', options: { cacheName: 'pages', networkTimeoutSeconds: 3 } }, { urlPattern: /\/assets\/.*\.(js|css|woff2?)$/, handler: 'CacheFirst', options: { cacheName: 'assets-keep', expiration: { maxEntries: 80, maxAgeSeconds: 2592000 } } }, { urlPattern: /data\/.*\.json$/, handler: 'NetworkFirst', options: { cacheName: 'data', networkTimeoutSeconds: 4 } }] },
    manifest: { name: 'TradinGo EGX Charts', short_name: 'EGX Charts', description: 'البورصة المصرية: أسعار، فرص، قائمة مراقبة', lang: 'ar', dir: 'rtl', theme_color: '#0f766e', background_color: '#0b1220', display: 'standalone', start_url: './',
      icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }] },
  })],
})
