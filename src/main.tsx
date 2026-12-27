import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
createRoot(document.getElementById('root')!).render(<App />)
// A new worker takes over on its own (skipWaiting + clientsClaim in the generated worker) and a fresh load always
// fetches the shell from the network with the HTTP cache bypassed, so a returning visitor never reads an old deploy.
// Nothing here forces a reload: an open tab keeps the bundle it loaded until he opens the page again, which is better
// than interrupting him mid-read or showing a blank frame while a new bundle boots. Main, 2026-12-21 16:30.
// No service worker. It served a stale shell and a stale bundle after a successful deploy: on 2026-12-27 the page sat on
// «جاري التحميل» for minutes, and clearing the worker and its caches made it render at once. A data app on the network does
// not need an offline copy, and the copy is what put old numbers in front of him. Every registered worker is removed and
// every cache deleted on load, so a returning browser is cleaned up too. Main, 2026-12-27 15:07.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => { r.unregister().catch(() => { /* none */ }) })).catch(() => { /* none */ })
}
if ('caches' in window) {
  caches.keys().then(ks => ks.forEach(k => { caches.delete(k).catch(() => { /* none */ }) })).catch(() => { /* none */ })
}
