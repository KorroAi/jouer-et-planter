// Mode hors connexion. La liste et la version sont remplies par outils/appli.py : ne pas les modifier à la main.
const VERSION = 'e68dcf3db2';
const FICHIERS = ["/app/app.css", "/app/img/icone-192.png", "/app/img/icone-512.png", "/app/img/icone-apple-180.png", "/app/img/icone-masque-512.png", "/app/img/icone.svg", "/app/img/logo.png", "/app/", "/app/js/actions.js", "/app/js/app.js", "/app/js/carte.js", "/app/js/config.js", "/app/js/donnees.js", "/app/js/equipe.js", "/app/js/jardin.js", "/app/js/moi.js", "/app/js/noyau.js", "/app/js/vues.js", "/app/manifest.webmanifest", "/app/vendor/leaflet.css", "/app/vendor/leaflet.js", "/app/vendor/qrcode.js", "/assets/fonts/X7n64b87HvSqjb_WIi2yDCRwoQ_k7367_DWu89U.woff2", "/wp-content/themes/twentytwentyfive/assets/fonts/manrope/Manrope-VariableFont_wght.woff2"];

const COQUILLE = `jp-coquille-${VERSION}`, CONTENU = 'jp-contenu', DONNEES = '/donnees/app.json', CONNUS = '/app/connus.json';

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

const nouveautes = (d) => [...d.evenements.map((x) => ({ id: `evenement/${x.id}`, titre: x.titre, texte: x.commune })), ...d.actus.map((x) => ({ id: `actu/${x.id}`, titre: x.titre, texte: x.resume }))];
const retenir = async (d) => (await caches.open(CONTENU)).put(CONNUS, new Response(JSON.stringify(nouveautes(d).map((x) => x.id))));

/** Le contenu : le réseau d'abord, la copie si le réseau manque ou traîne. */
async function contenu(requete) {
  const c = await caches.open(CONTENU);
  const reseau = fetch(requete).then(async (r) => {
    if (r.ok) { await c.put(DONNEES, r.clone()); await retenir(await r.clone().json()).catch(() => {}); }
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

/* Alertes : le téléphone réveille l'appli de temps en temps et regarde s'il y a du nouveau. */
self.addEventListener('periodicsync', (e) => {
  if (e.tag !== 'nouvelles') return;
  e.waitUntil((async () => {
    const c = await caches.open(CONTENU), avant = await c.match(CONNUS), r = await fetch(DONNEES, { cache: 'no-cache' });
    if (!r.ok) return;
    const d = await r.clone().json(), connus = avant ? await avant.json() : null;
    await c.put(DONNEES, r); await retenir(d);
    if (!connus) return;
    const neufs = nouveautes(d).filter((x) => !connus.includes(x.id));
    if (!neufs.length) return;
    const n = neufs[0], plusieurs = neufs.length > 1;
    await self.registration.showNotification(plusieurs ? `${neufs.length} nouveautés chez Jouer et Planter` : n.titre, { body: plusieurs ? neufs.map((x) => x.titre).join(', ') : n.texte, icon: '/app/img/icone-192.png', tag: 'nouvelles', lang: 'fr', data: plusieurs ? '/app/' : `/app/#/${n.id}` });
  })());
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const [ouverte] = await self.clients.matchAll({ type: 'window' });
    if (ouverte) { await ouverte.focus(); return ouverte.navigate(e.notification.data); }
    return self.clients.openWindow(e.notification.data);
  })());
});
