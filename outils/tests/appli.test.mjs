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
async function ouvrir({ donnees, sw = false, largeur = 390, serveur, memoire = true } = {}) {
  const s = serveur || await demarrer({ donnees, memoire }); if (!serveur) ouverts.push(s);
  const c = await nav.newContext({ viewport: { width: largeur, height: 844 }, locale: 'fr-FR', timezoneId: 'Europe/Paris', serviceWorkers: sw ? 'allow' : 'block', permissions: ['geolocation', 'clipboard-read', 'clipboard-write'], geolocation: { latitude: 44.73, longitude: 5.02 } });
  await c.route(/^https:/, (r) => {
    const u = r.request().url();
    if (u.includes('tile.openstreetmap')) return r.fulfill({ contentType: 'image/svg+xml', body: TUILE });
    if (u.includes('geo.api.gouv.fr')) return r.fulfill({ json: [{ nom: "L'Isle-sur-la-Sorgue", centre: { type: 'Point', coordinates: [5.05, 43.91] }, departement: { nom: 'Vaucluse' } }, { nom: 'Crest', centre: { type: 'Point', coordinates: [5.0222, 44.7283] }, departement: { nom: 'Drôme' } }, { nom: 'Crestet', centre: { type: 'Point', coordinates: [5.1, 44.2] }, departement: { nom: 'Vaucluse' } }], headers: { 'access-control-allow-origin': '*' } });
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
const ROUTES = ['', 'agenda', 'evenement/bientot', 'evenement/annule', 'evenement/passe', 'evenement/inconnu', 'actus', 'actu/21-evenements-d-arts', 'actu/inconnue', 'don', 'carte', 'jouer', 'jouer/village', 'jouer/avec/abc234', 'aider', 'aider/benevole', 'aider/artiste', 'aider/commune', 'aider/message', 'aider/inconnu', 'moi', 'asso', 'equipe', 'constructor', '%E0%A4%A'];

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

const venir = async (p, plus = async () => {}) => { await p.getByRole('button', { name: 'J’y vais' }).first().click(); await p.fill('dialog [name=nom]', 'Lina'); await plus(); await p.getByRole('button', { name: /Je confirme|Enregistrer/ }).click(); };
test('j’y vais : l’équipe le sait, je modifie, la date change, j’annule', async () => {
  const d = remplies(), { s, p, erreurs, aller } = await ouvrir({ donnees: d });
  const inscrits = () => [...(s.mem.m.get('jp:local:inscrits:bientot')?.values() || [])].map((x) => JSON.parse(x));
  await aller(''); await p.getByRole('button', { name: 'J’y vais' }).click(); await p.getByRole('button', { name: 'Je confirme' }).click(); await p.getByText('Écris ton prénom.').waitFor(); await p.keyboard.press('Escape');
  await venir(p, async () => {
    await p.getByRole('button', { name: 'Une personne de plus' }).click(); await p.getByLabel('Je peux donner un coup de main').check(); await p.selectOption('[name=trajet]', 'propose'); await p.fill('[name=places]', '3');
    await p.getByRole('button', { name: 'Je confirme' }).click(); await p.getByText('Écris d’où tu pars.').waitFor(); await p.fill('dialog [name=commune]', 'Gap');
    await p.getByRole('button', { name: 'Je confirme' }).click(); await p.getByText('Laisse un téléphone').waitFor(); await p.fill('dialog [name=contact]', '06 12 34 56 78');
  });
  await p.getByText('L’équipe sait que tu viens').waitFor(); await p.keyboard.press('Escape');
  assert.deepEqual(inscrits().map(({ le, ...x }) => x), [{ nom: 'Lina', contact: '06 12 34 56 78', personnes: 2, aide: true, trajet: 'propose', places: 3, commune: 'Gap', mot: '' }]);
  await aller('evenement/bientot'); await p.getByText('Vous êtes 2, tu donnes un coup de main, tu proposes 3 places en voiture').waitFor(); await p.getByText('2 personnes viennent').waitFor();
  await p.getByRole('button', { name: 'Modifier' }).click(); assert.equal(await p.inputValue('dialog [name=nom]'), 'Lina'); await p.getByRole('button', { name: 'Une personne de plus' }).click(); await p.getByRole('button', { name: 'Enregistrer' }).click(); await p.getByText('Vous êtes 3').waitFor(); assert.equal(inscrits()[0].personnes, 3);
  await aller('moi'); await p.locator('.evt').getByText('Fête <img').waitFor();
  d.evenements[1].debut = jour(6, '15:00'); d.maj = '2026-12-21T10:00:00.000Z'; s.git.fichiers.set('public/donnees/app.json', JSON.stringify(d));
  await p.reload(); await p.getByText('La date ou le lieu a changé').waitFor(); await p.locator('.evt').first().click(); await p.getByText('a changé depuis ta réponse').waitFor();
  await aller('moi'); assert.equal(await p.getByText('La date ou le lieu a changé').count(), 0);
  await aller('evenement/bientot'); await p.getByRole('button', { name: 'Je ne viens plus' }).click(); await p.locator('[data-oui]').click(); await p.getByText('à une prochaine fois').waitFor(); assert.equal(inscrits().length, 0);
  await aller('moi'); await p.getByText('Rien de prévu').waitFor(); assert.deepEqual(erreurs, []);
});

test('réseau coupé pendant l’inscription : rien n’est perdu, on peut réessayer', async () => {
  const { s, c, p, aller } = await ouvrir({ donnees: remplies() });
  await aller('evenement/bientot'); await c.route('**/api/public/', (r) => (r.request().method() === 'POST' ? r.abort() : r.continue()));
  await venir(p); await p.getByText('Pas de connexion.').waitFor(); assert.equal(await p.inputValue('dialog [name=nom]'), 'Lina');
  await c.unroute('**/api/public/'); await p.getByRole('button', { name: 'Je confirme' }).click(); await p.getByText('L’équipe sait').waitFor(); assert.equal(s.mem.m.get('jp:local:inscrits:bientot').size, 1);
});

test('événement retiré : je garde une trace et je peux l’enlever', async () => {
  const d = remplies(), { s, p, aller } = await ouvrir({ donnees: d }); await aller('evenement/bientot'); await venir(p); await p.getByText('L’équipe sait').waitFor(); await p.keyboard.press('Escape');
  d.evenements.splice(1, 1); d.maj = '2026-12-22T10:00:00.000Z'; s.git.fichiers.set('public/donnees/app.json', JSON.stringify(d));
  await aller('moi'); await p.reload(); await p.locator('.evt').first().click(); await p.getByRole('button', { name: 'Retirer de mes événements' }).click(); await p.getByText('Rien de prévu').waitFor();
});

test('aider : le message arrive à l’équipe, mes coordonnées sont retenues', async () => {
  const { s, p, erreurs, aller } = await ouvrir({ donnees: remplies() });
  const recues = () => [...(s.mem.m.get('jp:local:demandes')?.values() || [])].map((x) => JSON.parse(x));
  await aller('aider/benevole'); await p.getByRole('button', { name: 'Envoyer à l’équipe' }).click(); await p.getByText('Il manque « Ton prénom et ton nom ».').waitFor();
  await p.fill('[name=nom]', 'Zoé'); await p.fill('[name=contact]', 'bla'); await p.getByRole('button', { name: 'Envoyer à l’équipe' }).click(); await p.getByText('adresse email valide').waitFor();
  await p.fill('[name=contact]', 'zoe@exemple.fr'); await p.getByLabel('Servir le repas').check(); await p.getByRole('button', { name: 'Envoyer à l’équipe' }).click(); await p.getByText('C’est envoyé, merci !').waitFor(); await p.keyboard.press('Escape');
  assert.equal(recues()[0].envies, 'Servir le repas');
  await aller('aider'); await p.getByRole('button', { name: 'Je peux aider' }).click(); assert.equal(await p.inputValue('dialog [name=contact]'), 'zoe@exemple.fr'); await p.locator('dialog button:not([type])').click(); await p.getByText('C’est envoyé, merci !').waitFor(); await p.keyboard.press('Escape');
  assert.equal(recues()[1].besoin, 'Dix tables');
  for (const [r, champs] of [['commune', { commune: 'Die', mot: 'Pour la place' }], ['artiste', { art: 'conte' }], ['message', { mot: 'Bonjour' }]]) { await aller(`aider/${r}`); for (const [k, v] of Object.entries(champs)) await p.fill(`main [name=${k}]`, v); await p.locator('main button.btn--gros').click(); await p.getByText('C’est envoyé, merci !').waitFor(); await p.keyboard.press('Escape'); }
  assert.deepEqual(recues().map((x) => x.type), ['benevole', 'besoin', 'commune', 'artiste', 'message']); assert.deepEqual(erreurs, []);
});

test('sans mémoire branchée : tout marche encore, les messages partent par email', async () => {
  const { p, erreurs, aller } = await ouvrir({ donnees: remplies(), memoire: false });
  await aller('evenement/bientot'); await p.getByRole('button', { name: 'J’y vais' }).click(); await p.getByText('C’est noté dans tes événements').waitFor(); await aller('moi'); await p.locator('.evt').waitFor(); assert.equal(await p.locator('[data-alertes]').isVisible(), false);
  await aller('aider/benevole'); await p.fill('[name=nom]', 'Zoé'); await p.fill('[name=contact]', 'z@d.fr'); await p.locator('main button.btn--gros').click();
  const m = decodeURIComponent(await p.locator('dialog a[href^="mailto:"]').getAttribute('href')); assert.match(m, /^mailto:joueretplanter@proton\.me\?subject=Je veux être bénévole/); assert.match(m, /Nom : Zoé/); assert.deepEqual(erreurs, []);
});

test('dons, partage, code à scanner, newsletter', async () => {
  const { p, erreurs, aller } = await ouvrir({ donnees: remplies() });
  await aller('don'); assert.match(await p.getByRole('link', { name: 'Donner maintenant' }).getAttribute('href'), /helloasso\.com\/associations\/jouer-et-planter/);
  await p.getByRole('button', { name: /code à scanner/ }).click(); await p.locator('.stand__code svg').waitFor();
  await p.getByRole('button', { name: 'WhatsApp', exact: true }).click(); await p.getByText('rejoindre la chaîne').waitFor(); await p.keyboard.press('Escape');
  await p.getByRole('button', { name: /Envoyer le lien/ }).click(); await p.locator('[data-copie]').click();
  assert.match(await p.evaluate(() => navigator.clipboard.readText()), /helloasso/); await p.keyboard.press('Escape');
  await aller(''); await p.getByRole('button', { name: 'Être prévenu des nouveautés' }).click(); await p.locator('dialog [data-action=newsletter]').click(); await p.fill('[name=EMAIL]', 'a@b.fr'); await p.getByRole('button', { name: 'Je m’inscris' }).click(); await p.getByText('confirmer ton inscription').waitFor();
  assert.deepEqual(erreurs, []);
});

test('carte : filtres, recherche, près de moi', async () => {
  const { p, erreurs, aller } = await ouvrir({ donnees: remplies() });
  await aller('carte'); await p.locator('.point-carte').first().waitFor(); assert.equal(await p.locator('.point-carte').count(), 27);
  await p.locator('[data-filtre=agriculture]').click(); assert.equal(await p.locator('.point-carte').count(), 2);
  await p.locator('[data-filtre=agriculture]').click(); assert.equal(await p.locator('.point-carte').count(), 27);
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
  await p.getByRole('link', { name: /^Un événement/ }).click(); await p.fill('[name=titre]', 'Grande fête de Crest'); await p.reload(); await p.getByText('Ton brouillon a été retrouvé').waitFor();
  assert.equal(await p.inputValue('[name=titre]'), 'Grande fête de Crest');
  await p.getByRole('button', { name: 'Publier' }).click(); await p.getByText('Il manque « Quand ? ».').waitFor();
  await p.fill('[name=debut]', jour(12, '11:00')); await p.getByText('Plus de détails').click(); await p.fill('[name=fin]', jour(12, '19:00'));
  // L'apostrophe des téléphones et les tirets officiels
  const [cherche] = await Promise.all([p.waitForRequest(/geo\.api.*nom=l/), p.locator('[name=commune]').pressSequentially('l’isl', { delay: 10 })]); assert.match(cherche.url(), /nom=l%27/);
  await p.getByRole('button', { name: /Isle sur la Sorgue/ }).click(); assert.equal(await p.inputValue('[name=commune]'), 'L’Isle sur la Sorgue'); await p.fill('[name=commune]', '');
  await p.locator('[name=commune]').pressSequentially('cres', { delay: 30 }); await p.getByRole('button', { name: /Crest Drôme/ }).click();
  await p.fill('textarea[name=description]', 'Banquet **gratuit**.');
  await p.setInputFiles('[data-photo]', `${RACINE}public/images/sachet-graines-ouvert.jpg`); await p.locator('.champ-photo__vue img').waitFor();
  await p.getByRole('button', { name: 'Publier' }).click();
  await p.getByText('En ligne sur le site et dans l’appli.').waitFor({ timeout: 15000 });
  const e = JSON.parse(s.git.fichiers.get('public/donnees/app.json')).evenements[0]; assert.equal(e.lat, 44.7283); assert.match(e.photo, /\.jpg$/);
  await p.getByRole('button', { name: 'Affiche à scanner' }).click(); await p.locator('.stand__code svg').waitFor(); await p.keyboard.press('Escape');
  // Le lien partagé ouvre l'appli au bon endroit, avec la photo
  const v = await c.newPage(); await v.goto(`${s.url}/partage/${e.id}/`); await v.getByRole('heading', { name: 'Grande fête de Crest' }).waitFor(); assert.match(v.url(), /#\/evenement\//);
  assert.ok(await v.locator('.fiche__photo').evaluate((i) => i.decode().then(() => i.naturalWidth > 100)));
  assert.equal((await v.request.get(`${s.url}/partage/${e.id}/evenement.ics`)).headers()['content-type'], 'text/calendar; charset=utf-8');
  // Le site
  await v.goto(s.url + '/'); await v.locator('.jp2-agenda').getByText('Grande fête de Crest').waitFor(); await v.close();
  // Passage d'artistes, réglages, nouvelle, besoin
  await aller('equipe/passage'); await p.fill('[name=nom]', 'Crest'); await p.getByRole('button', { name: 'Crest Drôme' }).click(); await p.fill('[name=graines]', '15'); await p.getByRole('button', { name: 'Publier' }).click(); await p.getByText('Passage à Crest').waitFor();
  assert.deepEqual(JSON.parse(s.git.fichiers.get('public/donnees/app.json')).chiffres.map((x) => x.nombre), [135, 1, 22]);
  await aller('equipe/collecte'); await p.fill('[name=titre]', 'Un banquet'); await p.getByRole('button', { name: 'Publier' }).click(); await p.getByText(/objectif/i).last().waitFor(); await p.fill('[name=objectif]', '800'); await p.fill('[name=recolte]', '200'); await p.getByRole('button', { name: 'Publier' }).click(); await p.locator('#suivi').getByText('La collecte').waitFor();
  await aller('equipe/annonce'); await p.fill('textarea[name=texte]', 'Venez nombreux'); await p.getByRole('button', { name: 'Publier' }).click(); await p.locator('#suivi').getByText('L’annonce').waitFor();
  await aller('equipe/actu/nouveau'); await p.fill('[name=titre]', 'Belle journée'); await p.fill('[name=resume]', 'Merci à tous'); await p.getByRole('button', { name: 'Publier' }).click(); await p.locator('#suivi').getByText('Belle journée').waitFor();
  await aller('equipe/besoin/nouveau'); await p.fill('[name=titre]', 'Bancs'); await p.getByRole('button', { name: 'Publier' }).click(); await p.locator('#suivi').getByText('Bancs').waitFor();
  await aller(''); await p.getByText('Venez nombreux').waitFor(); await p.getByText('Belle journée').waitFor(); await p.getByText('Un banquet').waitFor();
  // Une inscription et une demande arrivent : l'équipe les voit et peut répondre
  const v2 = await c.newPage(); await v2.goto(`${s.url}/app/#/evenement/${e.id}`); await v2.reload(); await venir(v2, async () => { await v2.getByLabel('Je peux donner un coup de main').check(); await v2.fill('dialog [name=contact]', '06 12 34 56 78'); }); await v2.getByText('L’équipe sait').waitFor();
  await v2.goto(`${s.url}/app/#/aider/message`); await v2.fill('main [name=mot]', 'Une idée <b>'); await v2.locator('main button.btn--gros').click(); await v2.getByText('C’est envoyé').waitFor(); await v2.close();
  await aller('equipe'); await p.getByText('1 à traiter').waitFor(); await p.getByRole('link', { name: /Grande fête de Crest/ }).click(); await p.getByRole('heading', { name: 'Lina' }).waitFor();
  assert.equal(await p.getByRole('link', { name: 'WhatsApp' }).getAttribute('href'), 'https://wa.me/33612345678'); assert.equal(await p.getByRole('link', { name: 'Appeler' }).getAttribute('href'), 'tel:0612345678');
  await p.getByRole('button', { name: 'Copier la liste' }).click(); assert.equal(await p.evaluate(() => navigator.clipboard.readText()), 'Lina, coup de main, 06 12 34 56 78');
  await aller('equipe/demandes'); await p.getByText('Une idée <b>').waitFor(); await p.getByRole('button', { name: 'Traité' }).click(); await p.getByText('Tout est traité').waitFor();
  // Dupliquer, annuler, supprimer
  await aller(`equipe/evenement/${e.id}`); await p.getByRole('link', { name: 'Dupliquer' }).click(); await p.waitForTimeout(200); assert.equal(await p.inputValue('[name=titre]'), 'Grande fête de Crest'); assert.equal(await p.inputValue('[name=debut]'), '');
  await aller(`equipe/evenement/${e.id}`); await p.getByLabel('Cet événement est annulé').check(); assert.ok(await p.getByLabel('Prévenir les personnes inscrites').isChecked()); await p.getByRole('button', { name: /Enregistrer/ }).click(); await p.locator('#suivi').waitFor(); await aller('agenda'); await p.getByText('Annulé', { exact: true }).waitFor();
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
  // Une alerte arrive : elle s'affiche avec le bon lien, et jamais vers un autre site
  const o = await ouvrir({ donnees: remplies(), sw: true }); await o.aller(''); await o.p.waitForFunction(() => navigator.serviceWorker.controller);
  // Le navigateur de test refuse les notifications : on note celles que l'appli demande.
  const w = o.c.serviceWorkers()[0]; await w.evaluate(() => { self.vues = []; self.registration.showNotification = async (t, x) => { self.vues.push([t, x.body, x.data]); }; });
  const cdp = await o.c.newCDPSession(o.p); let id; cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => { id ??= e.registrations.find((r) => !r.isDeleted)?.registrationId; }); await cdp.send('ServiceWorker.enable'); await o.p.waitForTimeout(300);
  for (const a of [{ titre: 'Fête neuve', texte: 'Samedi', lien: '/app/#/evenement/neuf' }, { titre: 'X', texte: 'Y', lien: 'https://ailleurs.example' }]) await cdp.send('ServiceWorker.deliverPushMessage', { origin: o.s.url, registrationId: id, data: JSON.stringify(a) });
  let n = []; for (let i = 0; i < 20 && n.length < 2; i++) { await o.p.waitForTimeout(150); n = await w.evaluate(() => self.vues); }
  assert.deepEqual(n, [['Fête neuve', 'Samedi', '/app/#/evenement/neuf'], ['X', 'Y', '/app/']]);
});

test('une alerte ouverte avant la mise en ligne : la fiche apparaît toute seule', async () => {
  const d = remplies(), { s, p, aller } = await ouvrir({ donnees: d }); await aller('evenement/neuf'); await p.getByText('Événement introuvable').first().waitFor();
  d.evenements.push(evt('neuf', 'Fête toute neuve', 30)); d.maj = '2026-12-23T10:00:00.000Z'; s.git.fichiers.set('public/donnees/app.json', JSON.stringify(d)); await p.getByRole('heading', { name: 'Fête toute neuve' }).waitFor();
});

test('activer puis arrêter les alertes', async () => {
  const { s, c, p, erreurs, aller } = await ouvrir({ donnees: remplies(), sw: true });
  // Le service d'alerte de Google n'est pas joignable ici : un faux abonnement, le reste est réel.
  await c.addInitScript((url) => {
    let a = JSON.parse(sessionStorage.getItem('abo') || 'null'); const vrai = (x) => x && { ...x, options: {}, toJSON: () => x, unsubscribe: async () => { a = null; sessionStorage.removeItem('abo'); return true; } };
    let droit = sessionStorage.getItem('droit') || 'default'; Object.defineProperty(Notification, 'permission', { get: () => droit }); Notification.requestPermission = async () => { droit = 'granted'; sessionStorage.setItem('droit', droit); return droit; };
    PushManager.prototype.getSubscription = async () => vrai(a); PushManager.prototype.subscribe = async (o) => { if (o.applicationServerKey.length !== 65) throw new Error('clé'); a = { endpoint: url + '/telephone/moi', keys: { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' } }; sessionStorage.setItem('abo', JSON.stringify(a)); return vrai(a); };
  }, s.mem.url);
  await aller(''); await p.waitForFunction(() => navigator.serviceWorker.controller); await p.reload();
  const abo = () => [...(s.mem.m.get('jp:local:alertes')?.values() || [])].map((x) => JSON.parse(x));
  await venir(p); await p.getByRole('button', { name: 'Me le rappeler la veille' }).click(); await p.getByText('C’est bon, tu seras prévenu.').waitFor(); assert.deepEqual(abo().map((a) => a.evenements), [['bientot']]);
  await aller('moi'); const b = p.getByRole('button', { name: /Alertes sur ce téléphone/ }); await p.getByText('Activées').waitFor(); await b.click(); await p.getByText('Alertes arrêtées.').waitFor(); assert.equal(abo().length, 0); assert.equal(await b.getAttribute('aria-pressed'), 'false');
  // Les alertes de l'équipe et celles du public sont séparées, même sur un seul téléphone
  await aller('equipe'); await p.fill('[name=nom]', 'Ken'); await p.fill('[name=motDePasse]', 'jouer et planter'); await p.getByRole('button', { name: 'Entrer' }).click(); await p.getByRole('button', { name: /Me prévenir ici/ }).click(); await p.getByText('à chaque inscription et à chaque demande').waitFor();
  const equipe = () => s.mem.m.get('jp:local:equipe')?.size || 0; assert.equal(equipe(), 1); assert.equal(abo().length, 0);
  await aller('moi'); await p.getByText('Nouvelles dates et rappel la veille').waitFor(); assert.equal(await b.getAttribute('aria-pressed'), 'false');
  await b.click(); await p.getByText('C’est bon').waitFor(); assert.equal(abo().length, 1); await b.click(); await p.getByText('Alertes arrêtées.').last().waitFor(); assert.equal(abo().length, 0); assert.equal(equipe(), 1); assert.ok(await p.evaluate(() => sessionStorage.getItem('abo')));
  await b.click(); await p.getByText('C’est bon').last().waitFor(); await aller('evenement/bientot'); await p.getByRole('button', { name: 'Je ne viens plus' }).click(); await p.locator('[data-oui]').click(); await p.getByText('à une prochaine fois').waitFor(); assert.deepEqual(abo().map((a) => a.evenements), [[]]);
  assert.deepEqual(erreurs, []);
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

test('un fichier refusé au démarrage : l’appli se recharge seule, puis propose un bouton', async () => {
  const s = await demarrer({ donnees: remplies() }), n = await nav.newContext({ serviceWorkers: 'block' }), p = await n.newPage(); let refus = 1;
  await p.route('**/app/js/vues.js', (r) => (refus-- > 0 ? r.fulfill({ status: 403, body: 'non' }) : r.continue()));
  await p.goto(`${s.url}/app/`); await p.getByRole('heading', { name: 'Jouer pour s’unir' }).waitFor();
  refus = 99; await p.evaluate(() => sessionStorage.setItem('jp:secours', '1')); await p.reload(); await p.getByText('L’appli n’a pas pu s’ouvrir').waitFor();
  refus = 0; await p.getByRole('button', { name: 'Réessayer' }).click(); await p.getByRole('heading', { name: 'Jouer pour s’unir' }).waitFor(); await n.close(); await s.fermer();
});

/* ---------- Défauts trouvés pendant l'audit de décembre 2026 : ils ne doivent pas revenir ---------- */
const entrer = async (p, aller) => { await aller('equipe'); await p.fill('[name=nom]', 'Ken'); await p.fill('[name=motDePasse]', 'jouer et planter'); await p.getByRole('button', { name: 'Entrer' }).click(); await p.getByRole('heading', { name: 'Bonjour Ken' }).waitFor(); };

test('sans réponse du serveur, « J’y vais » ne fait jamais croire que c’est noté', async () => {
  const { s, c, p, aller } = await ouvrir({ donnees: remplies() }); await c.route('**/api/public/', (r) => r.abort());
  await aller('evenement/bientot'); await p.getByRole('button', { name: 'J’y vais' }).click(); await p.getByText('Pas de connexion.').waitFor(); assert.equal(await p.locator('.oui').count(), 0);
  await c.unroute('**/api/public/'); await venir(p); await p.getByText('L’équipe sait').waitFor(); assert.equal(s.mem.m.get('jp:local:inscrits:bientot').size, 1);
});

test('réponse gardée avant l’activation : à confirmer quand l’équipe reçoit les inscriptions', async () => {
  const { s, p, aller } = await ouvrir({ donnees: remplies(), memoire: false }); await aller('evenement/bientot'); await p.getByRole('button', { name: 'J’y vais' }).click(); await p.locator('.oui').waitFor();
  Object.assign(process.env, { KV_REST_API_URL: s.mem.url, KV_REST_API_TOKEN: 'memoire-de-test' }); await p.reload(); assert.equal(await p.locator('.oui').count(), 0);
  await venir(p); await p.getByText('L’équipe sait').waitFor(); assert.equal(s.mem.m.get('jp:local:inscrits:bientot').size, 1);
});

test('sans heure de fin, une fête dure jusqu’au soir', async () => {
  const { p, aller } = await ouvrir({ donnees: { ...remplies(), evenements: [evt('matin', 'Fête du matin', 0, { debut: jour(0, '00:01'), fin: '' })] } });
  await p.clock.setFixedTime(new Date(`${jour(0, '18:00')}`)); await aller(''); await p.getByText('En ce moment').waitFor(); await p.getByRole('button', { name: 'J’y vais' }).waitFor();
});

test('photo pas encore en ligne : elle apparaît toute seule', async () => {
  const d = remplies(); d.evenements[1].photo = '/donnees/photos/essai.jpg'; const { s, p, aller } = await ouvrir({ donnees: d });
  await aller('evenement/bientot'); await p.waitForTimeout(400); assert.equal(await p.locator('.fiche__photo').isVisible(), false);
  s.git.fichiers.set('public/donnees/photos/essai.jpg', readFileSync(`${RACINE}public/images/sachet-graines-ouvert.jpg`)); await p.locator('.fiche__photo').waitFor({ state: 'visible' });
  const v = JSON.parse(readFileSync(`${RACINE}vercel.json`, 'utf8')).headers.find((h) => h.source.includes('photos')); assert.ok(!v.headers.some((h) => h.key === 'Cache-Control'), 'une photo absente ne doit jamais être gardée en mémoire');
});

test('équipe : après publication on voit la mise en ligne, et tous les inscrits restent accessibles', async () => {
  const d = remplies(); for (let i = 0; i < 6; i++) d.evenements.push(evt(`n${i}`, `Rendez vous ${i}`, 20 + i));
  const { s, p, erreurs, aller } = await ouvrir({ donnees: d }); await entrer(p, aller);
  await p.evaluate(() => scrollTo(0, 9999)); await p.getByRole('link', { name: /Le bandeau de l’accueil/ }).click(); await p.fill('textarea[name=texte]', 'Bonjour à tous'); await p.getByRole('button', { name: 'Publier' }).click();
  await p.locator('#suivi').getByText('L’annonce').waitFor(); assert.equal(await p.evaluate(() => scrollY), 0);
  await aller('equipe/evenement/n5'); await p.getByRole('link', { name: 'Voir les inscrits' }).click(); await p.getByText('Personne pour le moment').waitFor();
  // Une panne au mauvais moment ne bloque pas les boutons
  s.mem.m.set('jp:local:demandes', new Map([['d1', JSON.stringify({ type: 'message', nom: 'Zoé', contact: 'z@d.fr', commune: '', mot: 'Coucou', le: new Date().toISOString(), fait: false })]]));
  await aller('equipe/demandes'); await p.getByText('Coucou').waitFor(); s.mem.panne = true; await p.getByRole('button', { name: 'Traité' }).click(); await p.locator('.message').waitFor(); s.mem.panne = false;
  await p.getByRole('button', { name: 'Traité' }).click(); await p.getByText('Tout est traité').waitFor(); assert.deepEqual(erreurs, []);
});

test('commune choisie dans la liste : le brouillon la garde en entier', async () => {
  const { p, aller } = await ouvrir({}); await entrer(p, aller); await aller('equipe/evenement/nouveau');
  await p.locator('[name=commune]').pressSequentially('cres', { delay: 20 }); await p.getByRole('button', { name: /Crest Drôme/ }).click(); await p.reload(); await p.getByText('Ton brouillon a été retrouvé').waitFor();
  assert.equal(await p.inputValue('[name=commune]'), 'Crest'); await p.getByText('Touche la carte pour déplacer le point.').waitFor();
});

test('les chiffres modifiés arrivent aussi sur le site, mots compris', async () => {
  const d = remplies(); d.chiffres[0] = { ...d.chiffres[0], prefixe: 'près de', nombre: 300, texte: 'sachets offerts' }; const { s, p } = await ouvrir({ donnees: d });
  await p.goto(`${s.url}/`); const b = p.locator('.jp2-compteur').first(); await b.getByText('sachets offerts').waitFor(); await b.scrollIntoViewIfNeeded(); await b.getByText('près de 300').waitFor();
});
