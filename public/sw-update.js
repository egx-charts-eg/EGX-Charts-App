// When a new service worker takes over, reload open tabs so users see the new build at once.
self.addEventListener('activate', (e) => {
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((cs) => Promise.all(cs.map((c) => c.navigate(c.url).catch(() => {})))));
});
