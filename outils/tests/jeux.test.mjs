// Les cinq jeux, serveur et appli : node --test outils/tests/jeux.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { demarrer } from '../serveur.mjs';
import { dimanche } from '../../api/_lib/jeux.mjs';

const RACINE = new URL('../../', import.meta.url).pathname, IMAGE = readFileSync(`${RACINE}public/images/sachet-graines-ouvert.jpg`);
// Le service public des communes, en faux : seul le serveur l'appelle.
const C = { 26108: ['Crest', 'Drôme', 5.02, 44.73], 26113: ['Die', 'Drôme', 5.37, 44.75], 83116: ['Saint-Maximin-la-Sainte-Baume', 'Var', 5.86, 43.45] };
const geo = createServer((q, r) => { const x = C[q.url.match(/communes\/(\w+)/)?.[1]]; r.statusCode = x ? 200 : 404; r.end(x ? JSON.stringify({ nom: x[0], departement: { nom: x[1] }, centre: { coordinates: [x[2], x[3]] } }) : '{}'); });
await new Promise((r) => geo.listen(0, '127.0.0.1', r)); process.env.JP_GEO_API = `http://127.0.0.1:${geo.address().port}`;
const nav = await createRequire('/')('playwright').chromium.launch();
const ouverts = []; test.after(async () => { await nav.close(); ouverts.forEach((s) => s.fermer()); geo.closeAllConnections(); geo.close(); });
const plus = (jour, n) => new Date(Date.parse(`${jour}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10), D = dimanche(), AVANT = plus(D, -7);

async function neuf({ lot = true } = {}) {
  const s = await demarrer({}); ouverts.push(s); let cookie = '';
  const envoyer = (ou) => async (corps, entetes = {}) => {
    const r = await fetch(`${s.url}/api/${ou}/`, corps ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-JP-Appli': '1', cookie: ou === 'admin' ? cookie : '', ...entetes }, body: JSON.stringify(corps) } : {});
    if (r.headers.get('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0];
    return { code: r.status, ...(await r.json()) };
  };
  const o = { s, jeu: envoyer('jeux'), admin: envoyer('admin'), rappels: envoyer('rappels'), h: (n) => s.mem.m.get(`jp:local:jeux:${n}`), cookie: () => cookie };
  await o.admin({ action: 'connexion', nom: 'Ken', motDePasse: 'jouer et planter' });
  if (lot) assert.equal((await o.admin({ action: 'jeux-lot', semaine: D, lot: { titre: 'Un panier', detail: '', offert: '' } })).code, 200);
  return o;
}
const jeton = (n) => `jeton-de-joueur-${String(n).padStart(4, '0')}`;
const fiche = (n, x = {}) => ({ action: 'jouer', jeton: jeton(n), nom: `Lina${'abcdefghij'[n]} Martin`, contact: `lina${n}@exemple.fr`, commune: 'Crest', accord: true, ...x });

test('la semaine finit toujours un dimanche, à l’heure de Paris', () => {
  assert.equal(dimanche(new Date('2026-12-27T22:30:00Z')), '2026-12-27'); assert.equal(dimanche(new Date('2026-12-27T23:30:00Z')), '2027-01-03'); assert.equal(dimanche(new Date('2026-12-28T10:00:00Z')), '2027-01-03');
  assert.equal(dimanche(new Date('2026-07-05T21:59:00Z')), '2026-07-05'); assert.equal(dimanche(new Date('2026-07-05T22:01:00Z')), '2026-07-12');
});

test('jouer : règlement, coordonnées, une seule participation, rien de privé en public', async () => {
  const { s, jeu } = await neuf();
  assert.equal((await jeu(fiche(1, { accord: false }))).code, 400); assert.equal((await jeu(fiche(1, { contact: 'rien' }))).code, 400); assert.equal((await jeu(fiche(1, { contact: '' }))).code, 400); assert.equal((await jeu(fiche(1, { jeton: 'x' }))).code, 400);
  const a = await jeu(fiche(1)); assert.equal(a.code, 200); assert.equal(a.moi.chances, 1); assert.match(a.moi.code, /^[a-z2-9]{6}$/);
  assert.equal((await jeu(fiche(1, { nom: 'Lina' }))).jeux.semaine.joueurs, 1, 'modifier sa fiche ne compte pas deux fois');
  assert.equal((await jeu(fiche(2, { contact: 'LINA1@exemple.fr' }))).code, 409);
  assert.equal((await jeu(fiche(3, { contact: '06 12 34 56 78' }))).code, 200); assert.equal((await jeu(fiche(4, { contact: '+33 6.12.34.56.78' }))).code, 409, 'même numéro écrit autrement');
  const r = await fetch(`${s.url}/api/jeux/`), t = await r.text(); assert.ok(!/exemple\.fr|06 12|Martin|jeton/.test(t)); assert.match(r.headers.get('cache-control'), /s-maxage/);
  assert.equal((await jeu(fiche(5), { origin: 'https://ailleurs.fr' })).code, 403); assert.equal((await jeu({ action: 'constructor', jeton: jeton(1) })).code, 400);
  const vide = await neuf({ lot: false }); assert.equal((await vide.jeu(fiche(1))).code, 409);
});

test('chaîne de graines : une chance par ami, cinq au plus, pas de triche', async () => {
  const { jeu, admin, h } = await neuf(), code = (await jeu(fiche(0))).moi.code, moi = async () => (await jeu({ action: 'moi', jeton: jeton(0) })).moi;
  await jeu(fiche(0, { parrain: code })); assert.equal((await moi()).chances, 1, 'on ne se parraine pas soi même');
  await jeu(fiche(1, { parrain: code })); assert.equal((await moi()).chances, 2);
  await jeu(fiche(1, { parrain: code })); await jeu({ action: 'partir', jeton: jeton(1) }); await jeu(fiche(1, { parrain: code })); assert.equal((await moi()).chances, 2, 'partir puis revenir ne compte pas');
  for (let i = 2; i < 9; i++) await jeu(fiche(i, { parrain: code })); const m = await moi(); assert.equal(m.chances, 6); assert.equal(m.chaine, 8);
  const pub = (await jeu()).semeurs; assert.deepEqual(pub, [{ nom: 'Linaa', n: 8 }]);
  const { semeurs } = await admin({ action: 'jeux-etat' }); await admin({ action: 'jeux-cacher', joueur: semeurs[0].id }); assert.deepEqual((await jeu()).semeurs, []); assert.equal(h('tirage:' + D).size, 9);
});

test('tirage : seulement après la semaine, une seule fois, puis un autre si la personne ne répond pas', async () => {
  const { jeu, admin, rappels, h, s } = await neuf(); await jeu(fiche(1)); await jeu(fiche(2));
  assert.equal((await rappels()).tirages, 0, 'pas de tirage pendant la semaine'); assert.deepEqual((await jeu()).gagnants, []);
  // On fait comme si ces participations dataient de la semaine d'avant
  s.mem.m.set(`jp:local:jeux:lots`, new Map([[AVANT, JSON.stringify({ titre: 'Un panier', detail: '', offert: '' })], [plus(AVANT, -7), JSON.stringify({ titre: 'Un livre' })]])); s.mem.m.set(`jp:local:jeux:tirage:${AVANT}`, h(`tirage:${D}`)); s.mem.m.delete(`jp:local:jeux:tirage:${D}`);
  assert.equal((await rappels()).tirages, 2); assert.equal((await rappels()).tirages, 0, 'jamais deux tirages');
  const { gagnants } = await jeu(); assert.equal(gagnants.length, 1); assert.match(gagnants[0].nom, /^Lina[bc]$/); assert.equal(gagnants[0].lot, 'Un panier'); assert.ok(!('contact' in gagnants[0]));
  const e = await admin({ action: 'jeux-etat' }), g = e.gagnants[0]; assert.match(g.contact, /@exemple/); assert.ok(e.gagnants[1].personne, 'semaine sans joueur');
  const n = g.nom.startsWith('Linab') ? 1 : 2; assert.deepEqual((await jeu({ action: 'moi', jeton: jeton(n) })).moi.gagne, { lot: 'Un panier' }); assert.equal((await jeu({ action: 'moi', jeton: jeton(3 - n) })).moi.gagne, null);
  const f = await admin({ action: 'jeux-retirer', semaine: AVANT }); assert.notEqual(f.gagnants[0].nom, g.nom); assert.equal((await admin({ action: 'jeux-retirer', semaine: AVANT })).code, 409);
});

test('le hasard respecte les chances de chacun', async () => {
  const { rappels, s, jeu } = await neuf(); let gagne = 0; const lots = new Map(), T = 600, x = (nom) => JSON.stringify({ nom, contact: 'a@b.fr', commune: '' });
  for (let i = 1; i <= T; i++) { const d = plus(D, -7 * i); lots.set(d, JSON.stringify({ titre: 'x' })); s.mem.m.set(`jp:local:jeux:tirage:${d}`, new Map([['a', x('Ana')], ['b', x('Bob')]])); s.mem.m.set(`jp:local:jeux:bonus:${d}`, new Map([['a', '2']])); }
  s.mem.m.set('jp:local:jeux:lots', lots); assert.equal((await rappels()).tirages, T); for (const v of s.mem.m.get('jp:local:jeux:gagnants').values()) if (JSON.parse(v).nom === 'Ana') gagne++;
  assert.ok(gagne > T * 0.66 && gagne < T * 0.84, `Ana a trois chances sur quatre, elle gagne ${gagne} fois sur ${T}`); assert.equal((await jeu()).gagnants.length, 6);
});

test('village contre village et jardins : une voix par téléphone, vraies communes seulement', async () => {
  const { jeu, admin } = await neuf(), v = (n, code) => jeu({ action: 'voter', jeton: jeton(n), code });
  assert.equal((await v(1, '26108')).code, 409, 'vote fermé'); assert.equal((await admin({ action: 'jeux-regler', jeu: 'village', reglage: { ouvert: true, enjeu: '', fin: plus(D, 9) } })).code, 400); assert.equal((await admin({ action: 'jeux-regler', jeu: 'village', reglage: { ouvert: true, enjeu: 'Une fête', fin: '2020-01-01' } })).code, 400);
  await admin({ action: 'jeux-regler', jeu: 'village', reglage: { ouvert: true, enjeu: 'Une fête', fin: plus(D, 9) } });
  assert.equal((await v(1, '99999')).code, 400); assert.equal((await v(1, '../x')).code, 400); await v(1, '26108'); await v(1, '26108'); await v(2, '83116'); await v(3, '83116');
  let c = (await jeu()).village.classement; assert.deepEqual(c.map((x) => [x.nom, x.n]), [['Saint Maximin la Sainte Baume', 2], ['Crest', 1]]);
  const m = (await v(3, '26108')).moi; assert.equal(m.voteNom, 'Crest'); c = (await jeu()).village; assert.deepEqual([c.total, c.classement[0].nom, c.classement[0].n], [3, 'Crest', 2]);
  await admin({ action: 'jeux-regler', jeu: 'village', reglage: { ouvert: true, enjeu: 'Une fête', fin: plus(D, 9) }, nouvelle: true }); assert.equal((await jeu()).village.total, 0); assert.equal((await jeu({ action: 'moi', jeton: jeton(1) })).moi.vote, '');
  await admin({ action: 'jeux-regler', jeu: 'jardin', reglage: { ouvert: true, objectif: '10', recompense: '' } }); await jeu({ action: 'planter', jeton: jeton(1), code: '26113' }); assert.deepEqual((await jeu()).jardin.lieux.map((x) => x.nom), ['Die']);
});

test('concours photo : rien ne s’affiche sans l’accord de l’équipe', async () => {
  const { s, jeu, admin, cookie, h } = await neuf(); await admin({ action: 'jeux-regler', jeu: 'photo', reglage: { ouvert: true, theme: 'Ma pousse', lot: 'Un livre', fin: plus(D, 9) } });
  const p = (n, x) => jeu({ ...fiche(n), action: 'photo', photo: IMAGE.toString('base64'), ...x }), voir = (id, ck = '') => fetch(`${s.url}/api/jeux/?photo=${id}`, { headers: { cookie: ck } });
  assert.equal((await p(1, { photo: Buffer.from('<svg onload=alert(1)>').toString('base64') })).code, 400); assert.equal((await p(1, { photo: Buffer.concat([IMAGE, Buffer.alloc(600000)]).toString('base64') })).code, 400);
  const m = (await p(1)).moi.photo; assert.equal(m.etat, 'attente'); assert.equal((await p(1)).code, 409); assert.deepEqual((await jeu()).photo.photos, []);
  assert.equal((await voir(m.id)).status, 404); const eq = await voir(m.id, cookie()); assert.equal(eq.status, 200); assert.equal(eq.headers.get('cache-control'), 'no-store'); assert.equal((await jeu({ action: 'aimer', jeton: jeton(2), id: m.id })).code, 404);
  await admin({ action: 'jeux-photo', id: m.id, etat: 'ok' }); const r = await voir(m.id); assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'image/jpeg');
  await jeu({ action: 'aimer', jeton: jeton(2), id: m.id }); assert.deepEqual((await jeu()).photo.photos.map((x) => [x.nom, x.n]), [['Linab', 1]]);
  await admin({ action: 'jeux-photo', id: m.id, etat: 'gagnant' }); assert.equal((await jeu()).photo.gagnant, m.id);
  await jeu({ action: 'partir', jeton: jeton(1) }); assert.equal((await voir(m.id)).status, 404); assert.equal(h(`image:${m.id}`), undefined); assert.deepEqual((await jeu()).photo.photos, []);
});

test('effacer mes informations efface aussi mes jeux', async () => {
  const { jeu, s } = await neuf(); await jeu(fiche(1)); await jeu({ action: 'partir', jeton: jeton(1) }); const tout = JSON.stringify([...s.mem.m].map(([a, b]) => [a, b instanceof Map ? [...b] : b])); assert.ok(!/lina1|Martin|Linab/.test(tout)); assert.equal((await jeu(fiche(2, { contact: 'lina1@exemple.fr' }))).code, 200);
});

test('sans mémoire branchée : fermé partout, sans erreur ; réservé à l’équipe', async () => {
  const { s, jeu, admin } = await neuf(), url = process.env.KV_REST_API_URL;
  const r = await fetch(`${s.url}/api/admin/`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-JP-Appli': '1' }, body: '{"action":"jeux-etat"}' }); assert.equal(r.status, 401);
  assert.equal((await admin({ action: 'jeux-lot', semaine: AVANT, lot: { titre: 'x' } })).code, 400); assert.equal((await admin({ action: 'jeux-lot', semaine: plus(D, 1), lot: { titre: 'x' } })).code, 400);
  await jeu(fiche(1)); assert.equal((await admin({ action: 'jeux-lot', semaine: D, lot: null })).code, 409, 'on ne retire pas un lot déjà joué');
  delete process.env.KV_REST_API_URL; assert.equal((await jeu()).actif, false); assert.equal((await jeu(fiche(1))).code, 503); assert.equal((await admin({ action: 'jeux-etat' })).actif, false); process.env.KV_REST_API_URL = url;
});

/* ---------- Dans un vrai navigateur ---------- */
for (const largeur of [320, 390, 1280]) {
  test(`parcours complet dans l’appli, ${largeur} px`, async () => {
    const { s, admin, jeu } = await neuf({ lot: false }), erreurs = [];
    const c = await nav.newContext({ viewport: { width: largeur, height: 844 }, locale: 'fr-FR', timezoneId: 'Europe/Paris', serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'] });
    await c.route(/^https:/, (r) => (r.request().url().includes('geo.api') ? r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: Object.entries(C).map(([code, x]) => ({ code, nom: x[0], departement: { nom: x[1] } })) }) : r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg"/>' })));
    const p = await c.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', (e) => erreurs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/status of 4\d\d|ERR_FAILED/.test(m.text())) erreurs.push(m.text()); });
    const aller = async (r) => { await p.goto(`${s.url}/app/#/${r}`); await p.waitForSelector('#bas a', { state: 'attached' }); await p.waitForTimeout(250); };
    const verifier = async (r) => { const e = await p.evaluate(() => ({ large: document.documentElement.scrollWidth - innerWidth, h1: document.querySelectorAll('main h1').length, texte: document.body.innerText })); assert.ok(e.large <= 0, `${r} dépasse de ${e.large} px`); assert.equal(e.h1, 1, r); assert.equal(e.texte.replace(/https?:\S+|\S+@\S+/g, '').match(/.{0,20}([;–—]|\p{L}-\p{L}| - ).{0,20}/u), null, r); };
    await aller('jouer'); await p.getByRole('heading', { name: 'Joue. Gagne. Sème.' }).waitFor(); await verifier('bientôt');
    // L'équipe ouvre les jeux depuis son espace
    await aller('equipe'); await p.fill('[name=nom]', 'Ken'); await p.fill('[name=motDePasse]', 'jouer et planter'); await p.getByRole('button', { name: 'Entrer' }).click(); await p.getByRole('link', { name: /Les jeux/ }).click(); await p.getByRole('link', { name: /Cette semaine/ }).click();
    await p.fill('[name=titre]', 'Un panier de légumes'); await verifier('lot'); await p.getByRole('button', { name: 'Enregistrer' }).click(); await p.getByText('Un panier de légumes').waitFor();
    for (const [nom, remplir] of [['Village contre village', { enjeu: 'Une fête gratuite', fin: plus(D, 9) }], ['Le concours photo', { theme: 'Ma pousse', lot: 'Un livre', fin: plus(D, 9) }], ['Les jardins semés', { objectif: '10' }]]) {
      await p.getByRole('link', { name: new RegExp(nom) }).click(); await p.getByRole('checkbox', { name: /ouvert/ }).check(); for (const [k, v] of Object.entries(remplir)) await p.fill(`[name=${k}]`, v); await verifier(nom); await p.getByRole('button', { name: 'Enregistrer' }).click(); await p.getByRole('heading', { name: 'Les jeux' }).waitFor();
    }
    await verifier('jeux équipe');
    // Une personne arrive avec le lien d'un ami, joue, invite à son tour
    const ami = (await jeu(fiche(9))).moi.code; await aller(`jouer/avec/${ami}`); await p.reload(); await p.getByRole('button', { name: 'Je joue, c’est gratuit' }).click();
    await p.fill('dialog [name=nom]', 'Malo'); await p.fill('dialog [name=contact]', 'malo@exemple.fr'); await p.getByRole('button', { name: 'Je participe' }).click(); await p.getByText('Coche la case').waitFor(); await p.check('dialog [name=accord]'); await p.getByRole('button', { name: 'Je participe' }).click(); await p.getByRole('heading', { name: 'Tu joues !' }).waitFor();
    assert.equal((await jeu({ action: 'moi', jeton: jeton(9) })).moi.chances, 2); await p.locator('dialog').getByRole('button', { name: 'Inviter un ami' }).click(); await p.getByRole('button', { name: 'Copier le message' }).click(); assert.match(await p.evaluate(() => navigator.clipboard.readText()), /app\/#\/jouer\/avec\/[a-z2-9]{6}$/); await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await verifier('jouer');
    await aller(''); await p.getByRole('link', { name: /À gagner cette semaine/ }).click(); await p.getByText('chance de gagner').waitFor();
    // Voter, semer, envoyer une photo
    const choisir = async (bouton, nom) => { await p.getByRole('button', { name: bouton }).first().click(); await p.fill('dialog input', nom); await p.locator('dialog [data-code]').getByText(nom, { exact: true }).click(); await p.locator('dialog').waitFor({ state: 'detached' }); };
    await p.locator('main').getByRole('link', { name: /Village contre village/ }).click(); await choisir('Voter pour mon village', 'Crest'); await p.locator('.classement .mien').getByText('1 voix').waitFor(); await choisir('Changer', 'Die'); await p.locator('.classement .mien').getByText('Die').waitFor(); assert.equal(await p.locator('.classement li').count(), 1); await verifier('village');
    await aller('jouer/jardin'); await choisir('J’ai semé vos graines', 'Crest'); await p.getByText('Ton jardin est sur la carte').first().waitFor(); await verifier('jardin');
    await aller('jouer/photo'); await p.getByRole('button', { name: 'Envoyer ma photo' }).click(); assert.equal(await p.inputValue('dialog [name=nom]'), 'Malo'); await p.setInputFiles('dialog [type=file]', { name: 'a.jpg', mimeType: 'image/jpeg', buffer: IMAGE }); await p.getByAltText('Aperçu de ta photo').waitFor(); await p.check('dialog [name=accord]'); await p.locator('dialog').getByRole('button', { name: 'Envoyer ma photo' }).click(); await p.getByText('Ta photo est bien arrivée').waitFor();
    await aller('equipe/photos'); await verifier('photos équipe'); await p.getByRole('button', { name: 'Afficher' }).click(); await p.getByText('Affichée').waitFor(); await aller('jouer/photo'); await p.reload(); await p.getByRole('button', { name: /Voter pour la photo de Malo/ }).click(); await p.locator('.aime[aria-pressed=true]').waitFor(); assert.ok(await p.locator('.galerie img').evaluate((i) => i.complete && i.naturalWidth > 0)); await verifier('photo');
    // Hors connexion : le message est clair ; puis tout effacer
    await c.route('**/api/jeux/', (r) => r.abort()); await aller('jouer/village'); await p.getByRole('button', { name: 'Changer' }).click(); await p.fill('dialog input', 'Crest'); await p.locator('dialog [data-code]').getByText('Crest').click(); await p.locator('dialog').getByText('Pas de connexion').waitFor(); await p.keyboard.press('Escape'); await c.unroute('**/api/jeux/');
    await aller('moi'); await p.getByRole('button', { name: 'Effacer mes informations' }).click(); await p.locator('[data-oui]').click(); await p.getByText('C’est effacé.').waitFor(); assert.equal((await admin({ action: 'jeux-etat' })).joueurs, 1); assert.equal((await jeu()).photo.photos.length, 0);
    assert.deepEqual(erreurs, []); await c.close();
  });
}
