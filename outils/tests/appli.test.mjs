// Tests de l'appli dans un vrai navigateur : node --test outils/tests/appli.test.mjs
// Demande Playwright et Chromium (npm i -g playwright && playwright install chromium).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { demarrer } from '../serveur.mjs';

const { chromium } = createRequire('/')('playwright');
const RACINE = new URL('../../', import.meta.url).pathname;
const jour = (n, h) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.toLocaleDateString('sv')}T${h}`; };
const base = () => JSON.parse(readFileSync(`${RACINE}public/donnees/app.json`, 'utf8'));
const evt = (id, titre, n, x = {}) => ({ id, titre, type: 'fete', debut: jour(n, '11:00'), fin: jour(n, '18:00'), lieu: 'Place', commune: 'Crest', description: 'Texte **gras**', apporter: '', inscription: '', statut: 'confirme', photo: '', lat: 44.7283, lng: 5.0222, ...x });
const remplies = () => ({ ...base(), maj: '2026-12-20T10:00:00.000Z', evenements: [evt('passe', 'Fête passée', -20), evt('bientot', 'Fête <img src=x onerror=window.pirate=1>', 5), evt('annule', 'Fête annulée', 9, { statut: 'annule' })], besoins: [{ id: 'tables', titre: 'Dix tables', type: 'materiel', texte: '', commune: 'Crest', trouve: false }], campagne: { titre: 'Un banquet', texte: '', objectif: 1000, recolte: 250, fin: '' }, annonce: { texte: 'Bonjour', lien: '/carte/' } });

const nav = await chromium.launch();
const ouverts = [];
test.after(async () => { await nav.close(); ouverts.forEach((s) => s.fermer()); });

const TUILE = '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#e4ecd9"/></svg>';
async function ouvrir({ donnees, sw = false, largeur = 390, serveur } = {}) {
  const s = serveur || await demarrer({ donnees }); if (!serveur) ouverts.push(s);
  const c = await nav.newContext({ viewport: { width: largeur, height: 844 }, locale: 'fr-FR', timezoneId: 'Europe/Paris', serviceWorkers: sw ? 'allow' : 'block', permissions: ['geolocation', 'clipboard-read', 'clipboard-write'], geolocation: { latitude: 44.73, longitude: 5.02 } });
  await c.route(/^https:/, (r) => {
    const u = r.request().url();
    if (u.includes('tile.openstreetmap')) return r.fulfill({ contentType: 'image/svg+xml', body: TUILE });
    if (u.includes('geo.api.gouv.fr')) return r.fulfill({ json: [{ nom: 'Crest', centre: { type: 'Point', coordinates: [5.0222, 44.7283] }, departement: { nom: 'Drôme' } }, { nom: 'Crestet', centre: { type: 'Point', coordinates: [5.1, 44.2] }, departement: { nom: 'Vaucluse' } }], headers: { 'access-control-allow-origin': '*' } });
    if (u.includes('sibforms')) return r.fulfill({ json: { success: true }, headers: { 'access-control-allow-origin': '*' } });
    if (u.includes('leaflet')) return r.fulfill({ path: `${RACINE}public/app/vendor/leaflet.${u.endsWith('css') ? 'css' : 'js'}` });
    return r.fulfill({ contentType: 'text/html', body: 'ailleurs' });
  });
  const p = await c.newPage(), erreurs = [];
  p.on('pageerror', (e) => erreurs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/status of (4|5)\d\d/.test(m.text())) erreurs.push(m.text()); });
  p.setDefaultTimeout(8000);
  const aller = async (r) => { await p.goto(`${s.url}/app/#/${r}`); await p.waitForSelector('#bas a', { state: 'attached' }); await p.waitForTimeout(150); };
  return { s, c, p, erreurs, aller };
}
const ROUTES = ['', 'agenda', 'agenda/miens', 'agenda/passes', 'evenement/bientot', 'evenement/annule', 'evenement/passe', 'evenement/inconnu', 'actus', 'actu/21-evenements-d-arts', 'actu/inconnue', 'don', 'carte', 'aider', 'aider/benevole', 'aider/benevole/bientot', 'aider/artiste', 'aider/commune', 'aider/besoins', 'moi', 'asso', 'equipe', 'constructor', '%E0%A4%A'];

for (const largeur of [320, 390, 768, 1280]) {
  test(`tous les écrans, ${largeur} px : aucune erreur, rien ne dépasse, règles de texte`, async () => {
    for (const donnees of [base(), remplies()]) {
      const { c, p, erreurs, aller } = await ouvrir({ donnees, largeur });
      for (const r of ROUTES) {
        await aller(r);
        const e = await p.evaluate(() => ({ large: document.documentElement.scrollWidth - innerWidth, h1: document.querySelectorAll('main h1').length, pirate: window.pirate, texte: document.body.innerText, sansNom: [...document.querySelectorAll('button, a')].filter((b) => b.checkVisibility() && !(b.innerText.trim() || b.getAttribute('aria-label') || b.querySelector('img[alt]:not([alt=""])'))).length }));
        assert.ok(e.large <= 0, `${r} dépasse de ${e.large} px`);
        assert.ok(e.h1 <= 1, `${r} a ${e.h1} titres principaux`);
        assert.equal(e.pirate, undefined); assert.equal(e.sansNom, 0, `${r} : bouton sans nom`);
        const interdits = e.texte.replace(/https?:\S+|\S+@\S+/g, '').match(/.{0,20}([;–—]|\p{L}-\p{L}| - ).{0,20}/u);
        assert.equal(interdits, null, `${r} : tiret ou point virgule visible « ${interdits?.[0]} »`);
      }
      assert.deepEqual(erreurs, []); await c.close();
    }
  });
}

test('je réponds, ça reste, et un changement de date est signalé', async () => {
  const d = remplies(), { s, p, erreurs, aller } = await ouvrir({ donnees: d });
  await aller('evenement/bientot');
  await p.getByRole('button', { name: 'J’y vais' }).click();
  await p.getByText('C’est noté').waitFor();
  assert.equal(await p.getByRole('button', { name: 'J’y vais' }).getAttribute('aria-pressed'), 'true');
  d.evenements[1].debut = jour(6, '15:00'); d.maj = '2026-12-21T10:00:00.000Z';
  s.git.fichiers.set('public/donnees/app.json', JSON.stringify(d));
  await aller('agenda/miens'); await p.reload();
  await p.getByText('La date ou le lieu a changé').waitFor();
  await p.locator('.sachet').first().click();
  await p.getByText('a changé depuis ta réponse').waitFor();
  await aller('agenda/miens'); assert.equal(await p.getByText('La date ou le lieu a changé').count(), 0);
  // Retiré par l'équipe : je garde une trace
  d.evenements.splice(1, 1); d.maj = '2026-12-22T10:00:00.000Z'; s.git.fichiers.set('public/donnees/app.json', JSON.stringify(d));
  await p.reload(); await p.locator('.sachet').first().click();
  await p.getByRole('button', { name: 'Retirer de mes événements' }).click();
  await p.getByText('Ton agenda est vide').waitFor();
  assert.deepEqual(erreurs, []);
});

test('mes plantations : ajouter, arroser, faire grandir, modifier, supprimer', async () => {
  const { p, erreurs, aller } = await ouvrir({});
  await aller('moi');
  await p.getByRole('button', { name: 'Ajouter' }).click();
  await p.fill('dialog [name=nom]', 'Tomates "rouges" <b>');
  const d = new Date(); d.setDate(d.getDate() - 4); await p.fill('dialog [name=date]', d.toLocaleDateString('sv'));
  await p.locator('dialog button.btn--vert').click();
  await p.getByText('il y a 4 jours').waitFor();
  await p.goto(p.url().replace('#/moi', '#/')); await p.getByText('a soif aujourd’hui').click();
  await p.getByRole('button', { name: 'J’ai arrosé' }).click();
  await p.getByText('Glou glou').waitFor(); assert.equal(await p.getByRole('button', { name: 'J’ai arrosé' }).count(), 0);
  for (const b of ['Ça lève !', 'C’est en fleur !', 'J’ai récolté !']) await p.getByRole('button', { name: b }).click();
  await p.getByText('Récolté, planté').waitFor();
  await p.getByRole('button', { name: /^Modifier/ }).click(); await p.fill('dialog [name=nom]', 'Courges'); await p.locator('dialog button.btn--vert').click();
  await p.getByRole('heading', { name: 'Courges' }).waitFor();
  await p.getByRole('button', { name: /^Modifier/ }).click(); await p.locator('[data-suppr]').click(); await p.locator('[data-oui]').click();
  await p.getByText('Tu as reçu un sachet').waitFor();
  assert.deepEqual(erreurs, []);
});

test('dons, partage, messages prêts à envoyer, newsletter', async () => {
  const { p, erreurs, aller } = await ouvrir({ donnees: remplies() });
  await aller('don');
  assert.match(await p.locator('iframe').getAttribute('src'), /helloasso\.com\/associations\/jouer-et-planter/);
  await p.getByRole('button', { name: 'Planter ma fleur' }).click(); await p.getByRole('button', { name: 'La voir' }).click();
  await p.locator('.plante[aria-label^="Mon don"]').waitFor();
  await aller('don'); await p.getByRole('button', { name: /Code à scanner/ }).click(); await p.locator('.stand__code svg').waitFor();
  await p.getByRole('button', { name: 'WhatsApp', exact: true }).click(); await p.getByText('rejoindre la chaîne').waitFor(); await p.keyboard.press('Escape');
  await p.getByRole('button', { name: /Partager le lien de don/ }).click(); await p.locator('[data-copie]').click();
  assert.match(await p.evaluate(() => navigator.clipboard.readText()), /helloasso/); await p.keyboard.press('Escape');
  await aller('aider/benevole/bientot'); await p.fill('[name=nom]', 'Zoé'); await p.fill('[name=commune]', 'Die'); await p.getByRole('button', { name: 'Préparer mon message' }).click();
  const m = decodeURIComponent(await p.locator('dialog a[href^="mailto:"]').getAttribute('href'));
  assert.match(m, /^mailto:joueretplanter@proton\.me\?subject=Bénévole pour/); assert.match(m, /Commune : Die/); await p.keyboard.press('Escape');
  await aller('actus'); await p.fill('[name=EMAIL]', 'a@b.fr'); await p.getByRole('button', { name: 'Je m’inscris' }).click(); await p.getByText('confirmer ton inscription').waitFor();
  assert.deepEqual(erreurs, []);
});

test('carte : filtres, recherche, près de moi', async () => {
  const { p, erreurs, aller } = await ouvrir({ donnees: remplies() });
  await aller('carte'); await p.locator('.point-fleur').first().waitFor(); assert.equal(await p.locator('.point-fleur').count(), 27);
  await p.locator('[data-filtre=agriculture]').click(); assert.equal(await p.locator('.point-fleur').count(), 2);
  await p.locator('[data-filtre=agriculture]').click(); assert.equal(await p.locator('.point-fleur').count(), 27);
  await p.locator('[data-filtre=fetes]').click(); assert.equal(await p.locator('#villes li').count(), 1, 'la fête de l’agenda est sur la carte');
  await p.locator('[data-filtre=fetes]').click(); await p.fill('#ville', 'briancon'); await p.locator('#villes button').click(); await p.locator('.leaflet-popup-content').getByText('Briançon').waitFor();
  await p.locator('#pres').click(); await p.getByText('tout près').waitFor();
  assert.deepEqual(erreurs, []);
});

test('retour en arrière au bon endroit, texte en cours jamais perdu', async () => {
  const { s, p, aller } = await ouvrir({ donnees: remplies() });
  await aller(''); await p.locator('.actu').first().scrollIntoViewIfNeeded(); const y = await p.evaluate(() => scrollY);
  await p.locator('.actu').first().click(); await p.waitForTimeout(200); assert.equal(await p.evaluate(() => scrollY), 0);
  await p.goBack(); await p.waitForTimeout(300); assert.ok(Math.abs(await p.evaluate(() => scrollY) - y) < 40);
  await aller('aider/artiste'); await p.fill('[name=nom]', 'Mon groupe');
  const d = remplies(); d.maj = '2026-12-25T00:00:00.000Z'; s.git.fichiers.set('public/donnees/app.json', JSON.stringify(d));
  await p.evaluate(() => dispatchEvent(new Event('online'))); await p.waitForTimeout(500);
  assert.equal(await p.inputValue('[name=nom]'), 'Mon groupe');
});

test('espace équipe : tout le parcours, du mot de passe au site', async () => {
  const { s, c, p, erreurs, aller } = await ouvrir({});
  await aller('equipe'); await p.fill('[name=nom]', 'Ken'); await p.fill('[name=motDePasse]', 'pas le bon'); await p.getByRole('button', { name: 'Entrer' }).click();
  await p.getByText('Mot de passe incorrect.').waitFor();
  await p.fill('[name=motDePasse]', 'jouer et planter'); await p.getByRole('button', { name: 'Entrer' }).click(); await p.getByRole('heading', { name: 'Bonjour Ken' }).waitFor();
  // Brouillon gardé
  await p.getByRole('link', { name: /Un événement/ }).click(); await p.fill('[name=titre]', 'Grande fête de Crest'); await p.reload(); await p.getByText('Ton brouillon a été retrouvé').waitFor();
  assert.equal(await p.inputValue('[name=titre]'), 'Grande fête de Crest');
  await p.getByRole('button', { name: 'Publier' }).click(); await p.getByText('Il manque « Début ».').waitFor();
  await p.fill('[name=debut]', jour(12, '11:00')); await p.fill('[name=fin]', jour(12, '19:00'));
  await p.locator('[name=commune]').pressSequentially('cres', { delay: 30 }); await p.getByRole('button', { name: /Crest Drôme/ }).click();
  await p.fill('textarea[name=description]', 'Banquet **gratuit**.');
  await p.setInputFiles('[data-photo]', `${RACINE}public/images/sachet-graines-ouvert.jpg`); await p.locator('.champ-photo__vue img').waitFor();
  await p.getByRole('button', { name: 'Publier' }).click();
  await p.getByText('En ligne sur le site et dans l’appli.').waitFor({ timeout: 15000 });
  const e = JSON.parse(s.git.fichiers.get('public/donnees/app.json')).evenements[0]; assert.equal(e.lat, 44.7283); assert.match(e.photo, /\.jpg$/);
  await p.getByRole('button', { name: 'Affiche à scanner' }).click(); await p.locator('.stand__code svg').waitFor(); await p.keyboard.press('Escape');
  // Le lien partagé ouvre l'appli au bon endroit, avec la photo
  const v = await c.newPage(); await v.goto(`${s.url}/partage/${e.id}/`); await v.getByRole('heading', { name: 'Grande fête de Crest' }).waitFor(); assert.match(v.url(), /#\/evenement\//);
  assert.ok(await v.locator('.grand-sachet__photo').evaluate((i) => i.decode().then(() => i.naturalWidth > 100)));
  assert.equal((await v.request.get(`${s.url}/partage/${e.id}/evenement.ics`)).headers()['content-type'], 'text/calendar; charset=utf-8');
  // Le site
  await v.goto(s.url + '/'); await v.locator('.jp2-agenda').getByText('Grande fête de Crest').waitFor(); await v.close();
  // Passage d'artistes, réglages, nouvelle, besoin
  await aller('equipe/passage'); await p.fill('[name=nom]', 'Crest'); await p.locator('.propositions button').first().click(); await p.fill('[name=graines]', '15'); await p.getByRole('button', { name: 'Publier' }).click(); await p.getByText('Passage à Crest').waitFor();
  assert.deepEqual(JSON.parse(s.git.fichiers.get('public/donnees/app.json')).chiffres.map((x) => x.nombre), [135, 1, 22]);
  await aller('equipe/collecte'); await p.fill('[name=titre]', 'Un banquet'); await p.getByRole('button', { name: 'Publier' }).click(); await p.getByText(/objectif/i).last().waitFor(); await p.fill('[name=objectif]', '800'); await p.fill('[name=recolte]', '200'); await p.getByRole('button', { name: 'Publier' }).click(); await p.locator('#suivi').getByText('La collecte').waitFor();
  await aller('equipe/annonce'); await p.fill('textarea[name=texte]', 'Venez nombreux'); await p.getByRole('button', { name: 'Publier' }).click(); await p.locator('#suivi').getByText('L’annonce').waitFor();
  await aller('equipe/actu/nouveau'); await p.fill('[name=titre]', 'Belle journée'); await p.fill('[name=resume]', 'Merci à tous'); await p.getByRole('button', { name: 'Publier' }).click(); await p.locator('#suivi').getByText('Belle journée').waitFor();
  await aller('equipe/besoin/nouveau'); await p.fill('[name=titre]', 'Bancs'); await p.getByRole('button', { name: 'Publier' }).click(); await p.locator('#suivi').getByText('Bancs').waitFor();
  await aller(''); await p.getByText('Venez nombreux').waitFor(); await p.getByText('Belle journée').waitFor(); await p.getByText('Un banquet').waitFor();
  // Dupliquer, annuler, supprimer
  await aller(`equipe/evenement/${e.id}`); await p.getByRole('link', { name: 'Dupliquer' }).click(); await p.waitForTimeout(200); assert.equal(await p.inputValue('[name=titre]'), 'Grande fête de Crest'); assert.equal(await p.inputValue('[name=debut]'), '');
  await aller(`equipe/evenement/${e.id}`); await p.getByLabel('Cet événement est annulé').check(); await p.getByRole('button', { name: /Enregistrer/ }).click(); await p.locator('#suivi').waitFor(); await aller('agenda'); await p.getByText('Annulé', { exact: true }).waitFor();
  await aller(`equipe/evenement/${e.id}`); await p.getByRole('button', { name: 'Supprimer' }).click(); await p.locator('[data-oui]').click(); await p.getByText('Supprimé : Grande fête').waitFor();
  assert.ok(![...s.git.fichiers.keys()].some((k) => k.includes(e.id)));
  await p.getByRole('button', { name: 'Se déconnecter' }).click(); await p.getByRole('button', { name: 'Entrer' }).waitFor();
  assert.deepEqual(erreurs, []);
});

test('hors connexion, mise à jour et alertes', async () => {
  const { s, c, p, aller } = await ouvrir({ donnees: remplies(), sw: true });
  await aller(''); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForFunction(() => navigator.serviceWorker.controller); await p.reload(); await p.waitForTimeout(400);
  await c.setOffline(true); s.fermer(); await p.reload();
  await p.getByText('Sans connexion').waitFor(); await p.getByText('Dix tables').waitFor();
  for (const r of ['agenda', 'carte', 'don', 'moi', 'aider/benevole']) { await aller(r); await p.locator('main h1').waitFor(); }
  await aller('carte'); assert.ok(await p.locator('#villes li').count() > 20);
  await c.close();
  // Alertes : on simule le réveil du téléphone
  const o = await ouvrir({ donnees: remplies(), sw: true }); 
  await o.aller(''); await o.p.waitForFunction(() => navigator.serviceWorker.controller); await o.p.reload(); await o.p.waitForTimeout(500);
  const d = remplies(); d.evenements.push(evt('neuf', 'Fête toute neuve', 30)); o.s.git.fichiers.set('public/donnees/app.json', JSON.stringify(d));
  // Le navigateur de test refuse les notifications : on note celles que l'appli demande.
  const w = o.c.serviceWorkers()[0]; await w.evaluate(() => { self.vues = []; self.registration.showNotification = async (t, x) => { self.vues.push([t, x.data]); }; });
  const cdp = await o.c.newCDPSession(o.p); let id; cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => { id ??= e.registrations.find((r) => !r.isDeleted)?.registrationId; }); await cdp.send('ServiceWorker.enable'); await o.p.waitForTimeout(300);
  await cdp.send('ServiceWorker.dispatchPeriodicSyncEvent', { origin: o.s.url, registrationId: id, tag: 'nouvelles' });
  let n = []; for (let i = 0; i < 20 && !n.length; i++) { await o.p.waitForTimeout(150); n = await w.evaluate(() => self.vues); }
  assert.deepEqual(n, [['Fête toute neuve', '/app/#/evenement/neuf']]);
});

test('une nouvelle version se propose puis remplace l’ancienne', async () => {
  const { s, p, aller } = await ouvrir({ sw: true });
  await aller(''); await p.waitForFunction(() => navigator.serviceWorker.controller); await p.reload(); await p.waitForTimeout(400);
  s.git.fichiers.set('public/app/sw.js', readFileSync(`${RACINE}public/app/sw.js`, 'utf8').replace(/VERSION = '[^']+'/, "VERSION = 'essai'"));
  await p.reload(); await p.getByText('Une nouvelle version est prête.').waitFor();
  await Promise.all([p.waitForEvent('load'), p.getByRole('button', { name: 'Mettre à jour' }).click()]); await p.waitForTimeout(400);
  assert.ok((await p.evaluate(() => caches.keys())).some((k) => k.includes('essai'))); assert.equal((await p.evaluate(() => caches.keys())).filter((k) => /coquille|appli/.test(k)).length, 1);
  assert.equal(await p.getByText('Une nouvelle version est prête.').count(), 0);
});
