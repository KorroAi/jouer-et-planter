// Inscriptions, demandes et alertes : node --test outils/tests/public.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createDecipheriv, createECDH, createPublicKey, hkdfSync, randomBytes, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { demarrer } from '../serveur.mjs';
import { chiffrer } from '../../api/_lib/alertes.mjs';

const jour = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('sv', { timeZone: 'Europe/Paris' });
const evt = (id, n, x = {}) => ({ id, titre: `Fête ${id}`, type: 'fete', debut: `${jour(n)}T11:00`, fin: '', lieu: 'Place', commune: 'Crest', description: '', apporter: '', inscription: '', statut: 'confirme', photo: '', ...x });
const donnees = { ...JSON.parse(readFileSync(new URL('../../public/donnees/app.json', import.meta.url))), evenements: [evt('hier', -1), evt('demain', 1), evt('annulee', 1, { statut: 'annule' }), evt('plus-tard', 20)] };
const s = await demarrer({ donnees }); test.after(() => s.fermer());
let cookie = '';
const envoyer = (ou) => async (corps, entetes = {}) => {
  const r = await fetch(`${s.url}/api/${ou}/`, corps ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-JP-Appli': '1', cookie: ou === 'admin' ? cookie : '', ...entetes }, body: JSON.stringify(corps) } : {});
  if (r.headers.get('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0];
  return { code: r.status, ...(await r.json()) };
};
const pub = envoyer('public'), admin = envoyer('admin'), rappels = envoyer('rappels');
const inscrire = (x) => pub({ action: 'inscrire', evenement: 'demain', jeton: 'jeton-lina-0000001', nom: 'Lina', personnes: 2, ...x });

/** Un téléphone qui sait lire les alertes qu'il reçoit, comme un vrai navigateur. */
function telephone(nom) {
  const e = createECDH('prime256v1'); e.generateKeys(); const auth = randomBytes(16);
  return {
    abonnement: { endpoint: `${s.mem.url}/telephone/${nom}`, keys: { p256dh: e.getPublicKey('base64url'), auth: auth.toString('base64url') } },
    lues: () => s.mem.alertes.filter((a) => a.telephone === nom).map(({ corps: b }) => {
      const sel = b.subarray(0, 16), cle = b.subarray(21, 86), h = (i, n, l) => Buffer.from(hkdfSync('sha256', i, sel, n, l));
      const ikm = Buffer.from(hkdfSync('sha256', e.computeSecret(cle), auth, Buffer.concat([Buffer.from('WebPush: info\0'), e.getPublicKey(), cle]), 32));
      const d = createDecipheriv('aes-128-gcm', h(ikm, 'Content-Encoding: aes128gcm\0', 16), h(ikm, 'Content-Encoding: nonce\0', 12)); d.setAuthTag(b.subarray(-16));
      return JSON.parse(Buffer.concat([d.update(b.subarray(86, -16)), d.final()]).subarray(0, -1).toString());
    }),
  };
}

test('chiffrement des alertes : exemple officiel de la norme (RFC 8291)', () => {
  const u = (t) => Buffer.from(t, 'base64url');
  assert.equal(chiffrer({ keys: { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' } }, 'When I grow up, I want to be a watermelon', { sel: u('DGv6ra1nlYgDCS1FRnbzlw'), privee: u('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw') }).toString('base64url'),
    'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});
test('s’inscrire, modifier, annuler : le total suit', async () => {
  assert.equal((await inscrire()).total, 2); assert.equal((await inscrire({ personnes: 5 })).total, 5);
  assert.equal((await inscrire({ jeton: 'jeton-malo-0000001', nom: 'Malo', personnes: 1 })).total, 6);
  assert.deepEqual((await pub()).comptes, { demain: 6 });
  assert.equal((await pub({ action: 'desinscrire', evenement: 'demain', jeton: 'jeton-lina-0000001' })).total, 1);
});
test('inscriptions impossibles expliquées', async () => {
  for (const [x, code, dit] of [[{ evenement: 'hier' }, 409, /terminé/], [{ evenement: 'annulee' }, 409, /annulé/], [{ evenement: 'rien' }, 404, /plus dans/], [{ evenement: '../x' }, 400, /./], [{ jeton: 'court' }, 400, /./], [{ nom: ' ' }, 400, /prénom/], [{ personnes: 0 }, 400, /une personne/], [{ personnes: 31 }, 400, /./], [{ aide: true }, 400, /téléphone/], [{ aide: true, contact: 'bla' }, 400, /valide/], [{ trajet: 'cherche', contact: '0612345678' }, 400, /départ/]]) {
    const r = await inscrire(x); assert.equal(r.code, code, JSON.stringify(x)); assert.match(r.erreur, dit);
  }
  assert.equal((await inscrire({ aide: true, contact: '+33 6 12 34 56 78', trajet: 'propose', places: 3, commune: 'Gap' })).code, 200);
  assert.equal((await pub({ action: 'inscrire' }, { origin: 'https://ailleurs.example' })).code, 403);
  assert.equal((await pub({ action: 'inscrire' }, { 'X-JP-Appli': '' })).code, 403);
});
test('le public ne voit jamais les noms ni les contacts', async () => {
  const t = JSON.stringify(await pub()); assert.ok(!/Malo|Lina|612/.test(t));
  assert.equal((await admin({ action: 'boite' })).code, 401);
});
test('demandes : reçues, traitées, supprimées, robots ignorés', async () => {
  assert.equal((await pub({ action: 'demande', type: 'benevole', nom: 'Camille', contact: 'c@d.fr', envies: ['Planter', 'Servir'], mot: '<b>oui</b>' })).recu, true);
  assert.equal((await pub({ action: 'demande', type: 'benevole', nom: 'Robot', contact: 'r@d.fr', siteweb: 'x' })).recu, true);
  assert.match((await pub({ action: 'demande', type: 'commune', nom: 'S', contact: 's@d.fr' })).erreur, /commune/);
  assert.match((await pub({ action: 'demande', type: 'autre', nom: 'S', contact: 's@d.fr' })).erreur, /type/);
  assert.equal((await pub({ action: 'demande', type: 'artiste', nom: 'S', contact: 's@d.fr', art: 'conte', lien: 'javascript:alert(1)' })).code, 400);
  await admin({ action: 'connexion', nom: 'Zoé', motDePasse: 'jouer et planter' });
  let b = await admin({ action: 'boite' }); assert.equal(b.demandes.length, 1); assert.equal(b.demandes[0].envies, 'Planter, Servir'); assert.equal(b.inscrits.demain.length, 2);
  b = await admin({ action: 'demande', id: b.demandes[0].id, fait: true }); assert.equal(b.demandes[0].fait, true);
  b = await admin({ action: 'demande', id: b.demandes[0].id, effacer: true }); assert.equal(b.demandes.length, 0);
  assert.equal((await admin({ action: 'demande', id: 'rien', fait: true })).code, 404);
});
test('alertes : publication, équipe, changement, rappel de la veille', async () => {
  const a = telephone('a'), b = telephone('b'), perdu = telephone('perdu'), eq = telephone('equipe');
  await pub({ action: 'alerter', abonnement: a.abonnement, evenements: ['demain'] }); await pub({ action: 'alerter', abonnement: b.abonnement }); await pub({ action: 'alerter', abonnement: perdu.abonnement });
  assert.equal((await pub({ action: 'alerter', abonnement: { ...a.abonnement, endpoint: 'https://interne.example/x' } })).code, 400);
  assert.equal((await admin({ action: 'alerte-equipe', abonnement: eq.abonnement, actif: true })).alerteEquipe, true);
  const p = await admin({ action: 'enregistrer', type: 'evenement', prevenir: true, element: evt('x', 30, { titre: 'Grande fête' }) });
  assert.equal(p.prevenus, 2); assert.equal((await admin({ action: 'boite' })).abonnes, 2, 'le téléphone perdu est retiré');
  assert.equal(a.lues()[0].titre, 'Grande fête'); assert.equal(a.lues()[0].lien, `/app/#/evenement/${p.id}`); assert.match(a.lues()[0].texte, /à 11 h, Place, Crest$/);
  // Seules les personnes inscrites sont prévenues d'un changement
  const { id, ...e } = donnees.evenements[1]; assert.equal((await admin({ action: 'enregistrer', type: 'evenement', id, prevenir: true, element: { ...e, lieu: 'Salle des fêtes' } })).prevenus, 1);
  assert.match(a.lues()[1].titre, /^Du nouveau : /); assert.equal(b.lues().length, 1);
  await pub({ action: 'demande', type: 'message', nom: 'Sacha', contact: 's@d.fr', mot: 'Bonjour' }); assert.equal(eq.lues().at(-1).titre, 'Nouveau message');
  assert.equal((await rappels()).rappels, 1); assert.equal((await rappels()).rappels, 0, 'un seul rappel'); assert.equal(a.lues().at(-1).titre, 'Demain : Fête demain');
  assert.equal((await admin({ action: 'alerte', texte: 'Il pleut, rendez vous à la salle' })).prevenus, 2);
  await pub({ action: 'taire', endpoint: a.abonnement.endpoint }); assert.equal((await admin({ action: 'boite' })).abonnes, 1);
  // La signature est celle attendue par les navigateurs
  const { t, k } = Object.fromEntries(s.mem.alertes[0].entetes.authorization.replace('vapid ', '').split(', ').map((x) => [x[0], x.slice(2)])), [x, y, z] = t.split('.'), pk = Buffer.from(k, 'base64url');
  assert.equal(k, (await pub()).cle);
  assert.ok(verify('sha256', Buffer.from(`${x}.${y}`), { key: createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: pk.subarray(1, 33).toString('base64url'), y: pk.subarray(33).toString('base64url') }, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }, Buffer.from(z, 'base64url')));
});
test('supprimer un événement efface ses inscriptions', async () => {
  await admin({ action: 'supprimer', type: 'evenement', id: 'demain' });
  assert.deepEqual((await pub()).comptes, {}); assert.ok(![...s.mem.m.keys()].some((k) => k.endsWith('inscrits:demain')));
});
test('trop d’envois : freiné ; mémoire en panne ou absente : message clair', async () => {
  let r; for (let i = 0; i < 110; i++) r = await pub({ action: 'desinscrire', evenement: 'plus-tard', jeton: 'jeton-lina-0000001' }, { 'x-forwarded-for': '1.2.3.4' });
  assert.equal(r.code, 429);
  s.mem.panne = true; r = await inscrire({ evenement: 'plus-tard' }); assert.equal(r.code, 502); assert.match(r.erreur, /Réessaie/); s.mem.panne = false;
  delete process.env.KV_REST_API_URL; assert.deepEqual(await pub(), { code: 200, actif: false, comptes: {} }); assert.equal((await inscrire()).code, 503); assert.equal((await admin({ action: 'boite' })).actif, false); assert.equal((await rappels()).rappels, 0);
});
