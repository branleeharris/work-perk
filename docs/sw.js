self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => {
  const d = e.data?.json() ?? {};
  e.waitUntil(self.registration.showNotification(d.title || 'Your drink is ready!', {
    body: d.body, tag: d.tag, icon: 'icon-192.png', requireInteraction: true, vibrate: [200, 90, 200, 90, 420],
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const page = open.find((c) => c.url.startsWith(self.registration.scope) && !c.url.includes('board'));
    return page ? page.focus() : self.clients.openWindow(self.registration.scope);
  })());
});
