// L'appli a été retirée du site. Ce fichier efface la copie gardée par les téléphones qui l'avaient ouverte.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('jp-')) await caches.delete(k);
  const ouvertes = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const c of ouvertes) if (new URL(c.url).pathname.startsWith('/app/')) c.navigate('/').catch(() => {});
  await self.registration.unregister();
})()));
