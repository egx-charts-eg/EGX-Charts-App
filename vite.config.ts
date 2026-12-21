import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
export default defineConfig({
  base: './',
  plugins: [react(), VitePWA({
    registerType: 'autoUpdate',
    // A returning visitor must never be left on a stale shell. Navigations and data are network-first with the browser's
// HTTP cache bypassed and no timeout fallback, so a slow network waits for the real index.html instead of serving an old
// one that points at a bundle the deploy has already removed. Without the bypass GitHub Pages' ten minute max-age on
// index.html let a shell sit one deploy behind. Main, 2026-12-21 16:30. Caches are versioned per build and outdated precaches are dropped on activate; hashed
// bundles stay cached for a week so a tab that spans a deploy keeps rendering. Main, 2026-12-15 10:31.
    workbox: { cacheId: 'egx-' + Date.now().toString(36), cleanupOutdatedCaches: true, navigateFallback: null, skipWaiting: true, clientsClaim: true, globPatterns: ['**/*.{js,css,svg,png,webp,webmanifest}'], maximumFileSizeToCacheInBytes: 3000000, runtimeCaching: [{ urlPattern: ({ request }: { request: Request }) => request.mode === 'navigate', handler: 'NetworkFirst', options: { cacheName: 'pages', fetchOptions: { cache: 'no-store' } } }, { urlPattern: /\/assets\/.*\.(js|css|woff2?)$/, handler: 'CacheFirst', options: { cacheName: 'assets-keep', expiration: { maxEntries: 60, maxAgeSeconds: 604800 } } }, { urlPattern: /data\/.*\.json$/, handler: 'NetworkFirst', options: { cacheName: 'data', fetchOptions: { cache: 'no-store' } } }] },
    manifest: { name: 'TradinGo EGX Charts', short_name: 'EGX Charts', description: 'البورصة المصرية: أسعار، فرص، قائمة مراقبة', lang: 'ar', dir: 'rtl', theme_color: '#0f766e', background_color: '#0b1220', display: 'standalone', start_url: './',
      icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }] },
  })],
})
