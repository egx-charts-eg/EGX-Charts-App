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
