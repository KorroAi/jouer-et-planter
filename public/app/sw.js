// Mode hors connexion. La liste et la version sont remplies par outils/appli.py : ne pas les modifier à la main.
const VERSION = '1d11f290da';
const FICHIERS = ["/app/app.css", "/app/img/icone-192.png", "/app/img/icone-512.png", "/app/img/icone-apple-180.png", "/app/img/icone-masque-512.png", "/app/img/icone.svg", "/app/img/logo.png", "/app/img/sachet-ferme.webp", "/app/img/sachet-ouvert.webp", "/app/", "/app/js/actions.js", "/app/js/app.js", "/app/js/carte.js", "/app/js/config.js", "/app/js/donnees.js", "/app/js/equipe-jeux.js", "/app/js/equipe.js", "/app/js/france.js", "/app/js/jeux.js", "/app/js/lien.js", "/app/js/moi.js", "/app/js/noyau.js", "/app/js/secours.js", "/app/js/vues-jeux.js", "/app/js/vues.js", "/app/manifest.webmanifest", "/app/vendor/leaflet.css", "/app/vendor/leaflet.js", "/app/vendor/qrcode.js", "/assets/fonts/X7n64b87HvSqjb_WIi2yDCRwoQ_k7367_DWu89U.woff2", "/wp-content/themes/twentytwentyfive/assets/fonts/manrope/Manrope-VariableFont_wght.woff2"];

const COQUILLE = `jp-coquille-${VERSION}`, CONTENU = 'jp-contenu', DONNEES = '/donnees/app.json';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(COQUILLE).then((c) => c.addAll(FICHIERS.map((u) => new Request(u, { cache: 'reload' })))));
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('jp-coquille-') && k !== COQUILLE) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('message', (e) => { if (e.data === 'activer') self.skipWaiting(); });

/** Le contenu : le réseau d'abord, la copie si le réseau manque ou traîne. */
async function contenu(requete) {
  const c = await caches.open(CONTENU);
  const reseau = fetch(requete).then(async (r) => {
    if (r.ok) await c.put(DONNEES, r.clone());
    return r;
  });
  const copie = async () => { const r = await c.match(DONNEES); if (!r) return null; const h = new Headers(r.headers); h.set('x-jp-copie', '1'); return new Response(await r.blob(), { headers: h }); };
  const attente = new Promise((ok) => setTimeout(ok, 6000, 'tard'));
  try {
    const r = await Promise.race([reseau, attente]);
    if (r === 'tard') { reseau.catch(() => {}); return (await copie()) || reseau; }
    return r.ok ? r : (await copie()) || r;
  } catch (e) { const r = await copie(); if (r) return r; throw e; }
}
/** Les photos : la copie d'abord. Leur nom change à chaque nouvelle version. */
async function photo(requete) {
  const c = await caches.open(CONTENU), deja = await c.match(requete);
  if (deja) return deja;
  const r = await fetch(requete);
  if (r.ok) c.put(requete, r.clone());
  return r;
}

self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname === DONNEES) return e.respondWith(contenu(e.request));
  if (u.pathname.startsWith('/donnees/photos/') || u.pathname.startsWith('/images/')) return e.respondWith(photo(e.request));
  if (e.request.mode === 'navigate' && u.pathname.startsWith('/app/')) return e.respondWith(caches.open(COQUILLE).then((c) => c.match('/app/')).then((r) => r || fetch(e.request)));
  if (FICHIERS.includes(u.pathname)) e.respondWith(caches.open(COQUILLE).then((c) => c.match(u.pathname)).then((r) => r || fetch(e.request)));
});

/* Alertes envoyées par l'équipe (api/_lib/alertes.mjs). */
self.addEventListener('push', (e) => {
  let a = {}; try { a = e.data.json(); } catch { /* message vide */ }
  e.waitUntil(self.registration.showNotification(a.titre || 'Jouer et Planter', { body: a.texte || 'Du nouveau dans l’appli', icon: '/app/img/icone-192.png', lang: 'fr', data: String(a.lien || '').startsWith('/app/') ? a.lien : '/app/' }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const [ouverte] = await self.clients.matchAll({ type: 'window' });
    if (ouverte) { try { await ouverte.focus(); return await ouverte.navigate(e.notification.data); } catch { /* fenêtre perdue : on en ouvre une */ } }
    return self.clients.openWindow(e.notification.data);
  })());
});
