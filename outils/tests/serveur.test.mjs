// node --test outils/tests/serveur.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { demarrer } from '../serveur.mjs';

const s = await demarrer({ motDePasse: 'un mot de passe' });
test.after(() => s.fermer());
let cookie = '';
const api = async (corps, entetes = {}) => {
  const r = await fetch(s.url + '/api/admin/', corps
    ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-JP-Appli': '1', cookie, ...entetes }, body: typeof corps === 'string' ? corps : JSON.stringify(corps) }
    : { headers: { cookie, ...entetes } });
  return { code: r.status, cookie: r.headers.get('set-cookie'), ...(await r.json()) };
};
const fete = { titre: 'Fête <b>test</b>, avec & signes; "bizarres"', type: 'fete', debut: '2027-06-05T11:00', fin: '2027-06-05T18:30', lieu: 'Place du village', commune: 'Crest', description: 'Ligne 1\n\nLigne 2 </script><script>alert(1)</script>', lat: 44.7283, lng: 5.0222 };
const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40, 1)]).toString('base64');

test('sans connexion, rien ne se publie', async () => {
  assert.deepEqual(await api(), { code: 200, cookie: null, configure: true, manques: [], connecte: false });
  assert.equal((await api({ action: 'enregistrer', type: 'evenement', element: fete })).code, 401);
  assert.equal((await api({ action: 'connexion', nom: 'Ken', motDePasse: 'faux' })).code, 401);
  assert.equal((await api({ action: 'connexion', nom: 'Ken', motDePasse: { a: 1 } })).code, 401);
  assert.equal(s.git.commits.length, 0);
});
test('demandes venues d’ailleurs ou illisibles refusées', async () => {
  assert.equal((await api({ action: 'connexion' }, { origin: 'https://mechant.example' })).code, 403);
  assert.equal((await api({ action: 'connexion' }, { origin: 'null' })).code, 403);
  assert.equal((await api({ action: 'connexion' }, { 'X-JP-Appli': '' })).code, 403);
  assert.equal((await api('{pas du json')).code, 400);
  assert.equal((await api('[]')).code, 400);
});
test('connexion', async () => {
  const r = await api({ action: 'connexion', nom: 'Ken <x>', motDePasse: 'un mot de passe' });
  assert.equal(r.code, 200); assert.equal(r.nom, 'Ken x'); assert.match(r.cookie, /HttpOnly; SameSite=Strict/);
  cookie = r.cookie.split(';')[0];
  assert.equal((await api()).connecte, true);
  assert.equal((await api(undefined, { cookie: cookie.slice(0, -2) + 'xx' })).connecte, false);
  assert.equal((await api(undefined, { cookie: 'jp_admin=n.importe' })).connecte, false);
});
let id;
test('un événement crée agenda, page de partage et fichier calendrier', async () => {
  const r = await api({ action: 'enregistrer', type: 'evenement', element: fete, photo: jpg });
  assert.equal(r.code, 200, r.erreur); id = r.id;
  assert.equal(id, 'fete-b-test-b-avec-signes-bizarres-2027-06-05');
  const f = s.git.fichiers, page = f.get(`public/partage/${id}/index.html`), ics = f.get('public/donnees/agenda.ics');
  assert.ok(!page.includes('<b>test') && !page.includes('</script><script>alert'), 'le HTML saisi est neutralisé');
  assert.match(page, /samedi 5 juin 2027 à 11 h/i);
  assert.match(ics, /DTSTART;TZID=Europe\/Paris:20270605T110000\r\n/);
  assert.match(ics.replace(/\r\n /g, ''), /SUMMARY:Fête <b>test<\/b>\\, avec & signes\\; "bizarres"/);
  ics.split('\r\n').forEach((l) => assert.ok(Buffer.byteLength(l) <= 75, l));
  const e = JSON.parse(f.get('public/donnees/app.json')).evenements[0];
  assert.match(e.photo, /^\/donnees\/photos\/.*\.jpg$/);
  assert.ok(f.get('public' + e.photo));
  assert.match(s.git.commits.at(-1).message, /^Ajoute evenement : .*\(appli, Ken x\)$/);
});
test('modifier garde l’adresse et nettoie l’ancienne photo', async () => {
  const avant = JSON.parse(s.git.fichiers.get('public/donnees/app.json')).evenements[0].photo;
  const r = await api({ action: 'enregistrer', type: 'evenement', id, element: { ...fete, titre: 'Nouveau titre', statut: 'annule', photo: '' } });
  assert.equal(r.id, id); assert.equal(s.git.fichiers.get('public' + avant), undefined);
  assert.match(s.git.fichiers.get('public/donnees/agenda.ics'), /STATUS:CANCELLED/);
});
test('saisies invalides expliquées', async () => {
  const essai = async (type, element, motif) => { const r = await api({ action: 'enregistrer', type, element }); assert.equal(r.code, 400); assert.match(r.erreur, motif); };
  await essai('evenement', { ...fete, titre: '' }, /Il manque le champ « titre »/);
  await essai('evenement', { ...fete, debut: '2027-02-30T10:00' }, /invalide/);
  await essai('evenement', { ...fete, fin: '2027-06-05T09:00' }, /après le début/);
  await essai('evenement', { ...fete, inscription: 'javascript:alert(1)' }, /https/);
  await essai('evenement', { ...fete, photo: '/donnees/photos/../../x' }, /photo/);
  await essai('actu', { titre: 'a', date: '2027-01-01', resume: 'b', lien: '//mechant.example' }, /lien/i);
  await essai('lieu', { nom: 'X', cat: ['constructor'], lat: 1, lng: 1 }, /inconnue/);
  await essai('lieu', { nom: 'X', cat: ['artistes'] }, /carte/);
  await essai('__proto__', {}, /inconnu/);
  assert.equal((await api({ action: 'enregistrer', type: 'actu', element: { titre: 'a', date: '2027-01-01', resume: 'b' }, photo: Buffer.from('<svg onload=alert(1)>........').toString('base64') })).code, 400);
  assert.equal((await api({ action: 'enregistrer', type: 'actu', id: '../../x', element: {} })).code, 400);
});
test('deux personnes publient en même temps : rien ne se perd', async () => {
  s.git.avantRef = () => {
    const d = JSON.parse(s.git.fichiers.get('public/donnees/app.json'));
    d.besoins.push({ id: 'tables', titre: 'Tables', type: 'materiel', texte: '', commune: '', trouve: false });
    s.git.commitExterne('public/donnees/app.json', JSON.stringify(d));
  };
  const r = await api({ action: 'enregistrer', type: 'besoin', element: { titre: 'Bancs', type: 'materiel' } });
  assert.deepEqual(r.donnees.besoins.map((b) => b.titre), ['Tables', 'Bancs']);
});
test('identifiants uniques, suppression complète', async () => {
  const a = await api({ action: 'enregistrer', type: 'actu', element: { titre: 'Été !', date: '2027-01-01', resume: 'r' } });
  const b = await api({ action: 'enregistrer', type: 'actu', element: { titre: 'Été', date: '2027-01-02', resume: 'r' } });
  assert.deepEqual([a.id, b.id], ['ete', 'ete-2']);
  assert.equal((await api({ action: 'supprimer', type: 'actu', id: 'ete' })).code, 200);
  assert.equal(s.git.fichiers.get('public/partage/ete/index.html'), undefined);
  assert.equal((await api({ action: 'supprimer', type: 'actu', id: 'ete' })).code, 404);
  assert.equal((await api({ action: 'supprimer', type: 'evenement', id })).code, 200);
  assert.ok(![...s.git.fichiers.keys()].some((k) => k.includes(id)));
  // Une actu d'origine n'a pas de page de partage : sa suppression doit quand même marcher.
  assert.equal((await api({ action: 'supprimer', type: 'actu', id: '21-evenements-d-arts' })).code, 200);
});
test('passage des artistes : ville et compteurs en une fois', async () => {
  const el = { nom: 'Embrun', lat: 44.56, lng: 6.49 };
  let r = await api({ action: 'passage', element: el, graines: 12 });
  assert.equal(r.code, 200, r.erreur); assert.deepEqual(r.donnees.chiffres.map((c) => c.nombre), [132, 1, 22]);
  const n = r.donnees.lieux.length;
  r = await api({ action: 'passage', element: { ...el, nom: 'EMBRUN' }, graines: 0 });
  assert.equal(r.donnees.lieux.length, n); assert.equal(r.donnees.chiffres[2].nombre, 23);
  r = await api({ action: 'passage', element: { nom: 'Vars', lat: 44.5, lng: 6.6 } });
  assert.deepEqual(r.donnees.lieux.find((l) => l.id === 'vars').cat, ['challenges', 'artistes']);
  assert.equal((await api({ action: 'passage', element: el, graines: -3 })).code, 400);
});
test('réglages : annonce, collecte, chiffres', async () => {
  const r = await api({ action: 'reglages', reglages: { annonce: { texte: 'Bonjour', lien: '/carte/' }, campagne: { titre: 'Un banquet', objectif: '500', recolte: '120' }, chiffres: [{ id: 'graines', prefixe: 'plus de', nombre: '150', texte: 'sachets' }] } });
  assert.equal(r.code, 200, r.erreur); assert.equal(r.donnees.chiffres[0].nombre, 150); assert.equal(r.donnees.chiffres[1].nombre, 1); assert.equal(r.donnees.campagne.recolte, 120);
  assert.equal((await api({ action: 'reglages', reglages: { chiffres: [{ id: 'graines', nombre: 'abc', texte: 'x' }] } })).code, 400);
  assert.equal((await api({ action: 'reglages', reglages: { annonce: null, campagne: null } })).donnees.campagne, null);
});
test('panne GitHub et réglages manquants : message clair', async () => {
  s.git.panne = 401; assert.match((await api({ action: 'supprimer', type: 'besoin', id: 'tables' })).erreur, /JP_GITHUB_TOKEN/); s.git.panne = null;
  const p = process.env.JP_ADMIN_MOT_DE_PASSE;
  process.env.JP_ADMIN_MOT_DE_PASSE = 'court'; assert.match((await api()).manques[0], /12 caractères/);
  process.env.JP_ADMIN_MOT_DE_PASSE = 'un autre mot de passe'; assert.equal((await api()).connecte, false);
  process.env.JP_ADMIN_MOT_DE_PASSE = p;
});
