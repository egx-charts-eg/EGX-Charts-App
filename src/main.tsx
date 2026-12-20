import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
createRoot(document.getElementById('root')!).render(<App />)
// Always move to the newest deployed version: check for a new service worker often and reload once when it takes over.
if ('serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller; let done = false
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !done) { done = true; location.reload() } })
  navigator.serviceWorker.ready.then(r => { const u = () => { r.update().catch(() => { /* offline */ }) }; u(); setInterval(u, 60000); document.addEventListener('visibilitychange', () => { if (!document.hidden) u() }) }).catch(() => { /* none */ })
}

// A tab keeps the bundle it loaded, and the service worker's own update can be answered from the browser's HTTP cache:
// GitHub Pages serves sw.js with a ten minute max-age, so a fix shipped at 11:37 was still not on screen at 12:13. The
// page now asks for the shell itself, uncached, and reloads when the bundle hash changes, so what he sees is never an
// old tab. Main, 2026-12-20 12:18.
{
  const now = () => [...document.scripts].map(s => s.src).find(s => /\/assets\/index-[A-Za-z0-9_-]+\.js$/.test(s)) || ''
  let seen = now()
  setInterval(async () => {
    try {
      const html = await (await fetch('./index.html?cb=' + Date.now(), { cache: 'no-store' })).text()
      const m = html.match(/assets\/index-[A-Za-z0-9_-]+\.js/)
      if (!m) return
      const next = new URL(m[0], location.href).href
      if (seen && next !== seen) { seen = next; location.reload() }
    } catch { /* offline: keep the tab as it is */ }
  }, 120000)
}
