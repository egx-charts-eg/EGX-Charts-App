import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
createRoot(document.getElementById('root')!).render(<App />)
// A new worker takes over on its own (skipWaiting + clientsClaim in the generated worker) and a fresh load always
// fetches the shell from the network with the HTTP cache bypassed, so a returning visitor never reads an old deploy.
// Nothing here forces a reload: an open tab keeps the bundle it loaded until he opens the page again, which is better
// than interrupting him mid-read or showing a blank frame while a new bundle boots. Main, 2026-12-21 16:30.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.ready.then(r => {
    const u = () => { r.update().catch(() => { /* offline */ }) }
    u(); setInterval(u, 60000); document.addEventListener('visibilitychange', () => { if (!document.hidden) u() })
  }).catch(() => { /* none */ })
}
