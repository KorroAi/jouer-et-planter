// Espace équipe de l'appli : connexion et publication.
//   GET  /api/admin/          → { configure, manques, connecte, nom, donnees? }
//   POST /api/admin/          → { action: connexion | deconnexion | enregistrer | supprimer | passage | reglages, … }
//        les jeux : jeux-etat | jeux-lot | jeux-regler | jeux-photo | jeux-retirer | jeux-cacher
//        et pour la mémoire privée : boite | demande | desinscrire | alerte | alerte-equipe
// Réglages Vercel : JP_ADMIN_MOT_DE_PASSE et JP_GITHUB_TOKEN (voir APPLI.md).
import { randomBytes } from 'node:crypto';
import { IDENTIFIANT, collection, lirePhoto, lireReglages, slug } from './_lib/regles.mjs';
import { ConflitGitHub, lireFichier, publier, tete } from './_lib/github.mjs';
import { calendrier, pagePartage } from './_lib/rendu.mjs';
import { Refus, lireCorps, repondre, verifierOrigine } from './_lib/http.mjs';
import { cle, enObjets, expiration, memoireActive, redis } from './_lib/memoire.mjs';
import { abonnementValide, idAbonnement, prevenir } from './_lib/alertes.mjs';
import { equipeJeux } from './_lib/jeux.mjs';
import { aParis, enClair, finie } from './_lib/contenu.mjs';
import { freiner, recompter } from './public.mjs';
import { creerCookie, effacerCookie, lireSession, manques, motDePasseCorrect } from './_lib/session.mjs';

const FICHIER = 'public/donnees/app.json';
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function lireDonnees() {
  const sha = await tete();
  return { sha, donnees: JSON.parse(await lireFichier(FICHIER, sha)) };
}

/** Lit la dernière version, applique le changement, publie. Recommence si quelqu'un a publié au même moment. */
async function modifier(auteur, changement) {
  for (let essai = 1; ; essai++) {
    const { sha, donnees } = await lireDonnees();
    const { message, fichiers = [], id } = changement(donnees);
    donnees.maj = new Date().toISOString();
    try {
      await publier(sha, [
        { chemin: FICHIER, texte: JSON.stringify(donnees, null, 1) + '\n' },
        { chemin: 'public/donnees/agenda.ics', texte: calendrier(donnees.evenements, donnees.maj) },
        ...fichiers,
      ], `${message} (appli, ${auteur})`);
      return { donnees, id };
    } catch (e) {
      if (!(e instanceof ConflitGitHub) || essai >= 4) throw e;
      await pause(250 * essai);
    }
  }
}

const PARTAGEABLE = ['evenement', 'actu'];
const photoDeLAppli = (p) => p && p.startsWith('/donnees/photos/');

function enregistrer(donnees, corps, image) {
  const c = collection(corps.type), liste = donnees[c.cle];
  const propre = c.lire(corps.element && typeof corps.element === 'object' ? corps.element : {}, donnees);
  const fichiers = [];
  let ancien = null, id = corps.id;
  if (id) {
    ancien = liste.find((e) => e.id === id);
    if (!ancien) throw new Refus(404, 'Cet élément n’existe plus. Recharge la page.');
  } else {
    if (liste.length >= c.max) throw new Refus(400, 'La liste est pleine.');
    const pris = new Set([...donnees.evenements, ...donnees.actus, ...liste].map((e) => e.id));
    const base = c.nommer(propre);
    id = base;
    for (let n = 2; pris.has(id); n++) id = `${base}-${n}`;
  }
  if (c.avecPhoto) {
    if (image) {
      const nom = `${id}-${image.jeton}.${image.extension}`;
      fichiers.push({ chemin: `public/donnees/photos/${nom}`, octets: image.octets });
      propre.photo = `/donnees/photos/${nom}`;
    }
    if (ancien && photoDeLAppli(ancien.photo) && ancien.photo !== propre.photo) fichiers.push({ chemin: 'public' + ancien.photo, supprimer: true });
  }
  const element = { id, ...propre };
  if (ancien) liste[liste.indexOf(ancien)] = element; else liste.push(element);
  if (c.cle === 'evenements') liste.sort((a, b) => a.debut.localeCompare(b.debut));
  if (c.cle === 'actus') liste.sort((a, b) => b.date.localeCompare(a.date));
  if (c.cle === 'lieux') donnees.carteMaj = aParis().slice(0, 10);
  if (PARTAGEABLE.includes(corps.type)) {
    fichiers.push({ chemin: `public/partage/${id}/index.html`, texte: pagePartage(corps.type, element) });
    if (corps.type === 'evenement') fichiers.push({ chemin: `public/partage/${id}/evenement.ics`, texte: calendrier([element], new Date().toISOString()) });
  }
  return { id, fichiers, message: `${ancien ? 'Modifie' : 'Ajoute'} ${corps.type} : ${element.titre || element.nom}` };
}

function supprimer(donnees, corps) {
  const c = collection(corps.type), liste = donnees[c.cle], i = liste.findIndex((e) => e.id === corps.id);
  if (i < 0) throw new Refus(404, 'Cet élément est déjà supprimé.');
  const [e] = liste.splice(i, 1), fichiers = [];
  if (photoDeLAppli(e.photo)) fichiers.push({ chemin: 'public' + e.photo, supprimer: true });
  // Les actus d'origine du site n'ont pas de page de partage : elles gardent leur propre adresse.
  if (corps.type === 'evenement') fichiers.push({ chemin: `public/partage/${e.id}/evenement.ics`, supprimer: true });
  if (PARTAGEABLE.includes(corps.type) && !e.sansPartage) fichiers.push({ chemin: `public/partage/${e.id}/index.html`, supprimer: true });
  if (c.cle === 'lieux') donnees.carteMaj = aParis().slice(0, 10);
  return { id: e.id, fichiers, message: `Supprime ${corps.type} : ${e.titre || e.nom}` };
}

/** Après une sortie : ajoute la ville sur la carte et fait avancer les compteurs, en une fois. */
function passage(donnees, corps) {
  const lieu = collection('lieu').lire({ ...corps.element, cat: ['artistes'] }, donnees);
  const graines = Number(corps.graines || 0), sorties = Number(corps.sorties ?? 1);
  if (!Number.isInteger(graines) || graines < 0 || graines > 100000) throw new Refus(400, 'Le nombre de sachets est invalide.');
  if (!Number.isInteger(sorties) || sorties < 0 || sorties > 100) throw new Refus(400, 'Le nombre de sorties est invalide.');
  const existant = donnees.lieux.find((l) => slug(l.nom) === slug(lieu.nom));
  let id = existant?.id;
  if (existant) { if (!existant.cat.includes('artistes')) existant.cat.push('artistes'); } else ({ id } = enregistrer(donnees, { type: 'lieu', element: lieu }));
  donnees.carteMaj = aParis().slice(0, 10);
  for (const c of donnees.chiffres) {
    if (c.id === 'graines') c.nombre += graines;
    if (c.id === 'evenements') c.nombre += sorties;
  }
  return { id, message: `Passage des artistes : ${lieu.nom}` };
}

/** Prévient les téléphones abonnés. Un événement modifié ne prévient que les personnes inscrites. */
async function annoncer(corps, { id, donnees }) {
  const e = donnees[collection(corps.type).cle].find((x) => x.id === id), lien = `/app/#/${corps.type}/${id}`;
  try {
    if (corps.type === 'actu') return await prevenir('alertes', { titre: e.titre, texte: e.resume, lien });
    if (corps.type === 'besoin') return await prevenir('alertes', { titre: `On cherche : ${e.titre}`, texte: e.texte || e.commune || 'Tu peux aider ?', lien: '/app/#/aider' });
    if (corps.type !== 'evenement') return 0;
    const texte = `${enClair(e.debut)}, ${[e.lieu, e.commune].filter(Boolean).join(', ')}`;
    if (finie(e)) return 0; // une date passée ajoutée après coup ne dérange personne
    if (!corps.id) return await prevenir('alertes', { titre: e.titre, texte, lien });
    return await prevenir('alertes', { titre: e.statut === 'annule' ? `Annulé : ${e.titre}` : `Du nouveau : ${e.titre}`, texte, lien }, (a) => a.evenements?.includes(id));
  } catch (err) { console.error(err); return 0; } // la publication, elle, a bien marché
}

/** La mémoire privée : inscriptions, demandes et alertes. */
async function boite(corps) {
  if (corps.action === 'demande') {
    const [v] = await redis(['HGET', cle('demandes'), corps.id]);
    if (!v) throw new Refus(404, 'Cette demande n’existe plus.');
    await redis(corps.effacer === true ? ['HDEL', cle('demandes'), corps.id] : ['HSET', cle('demandes'), corps.id, JSON.stringify({ ...JSON.parse(v), fait: corps.fait === true })]);
  }
  if (corps.action === 'desinscrire') {
    if (!IDENTIFIANT.test(corps.evenement)) throw new Refus(400, 'Identifiant invalide.');
    await redis(['HDEL', cle(`inscrits:${corps.evenement}`), corps.id]); await recompter(corps.evenement);
  }
  if (corps.action === 'alerte-equipe') {
    if (!abonnementValide(corps.abonnement)) throw new Refus(400, 'Ce téléphone ne peut pas recevoir d’alertes.');
    const { endpoint, keys: { p256dh, auth } } = corps.abonnement, id = idAbonnement(endpoint);
    await redis(corps.actif === true ? ['HSET', cle('equipe'), id, JSON.stringify({ endpoint, keys: { p256dh, auth } })] : ['HDEL', cle('equipe'), id]);
  }
  if (corps.action === 'alerte') {
    const { texte: t } = lireReglages({ annonce: { texte: corps.texte } }, {}).annonce || {};
    if (!t) throw new Refus(400, 'Écris le message à envoyer.');
    return { prevenus: await prevenir('alertes', { titre: 'Jouer et Planter', texte: t, lien: '/app/' }) };
  }
  const [demandes, cles, abonnes, moi] = await redis(['HGETALL', cle('demandes')], ['HKEYS', cle('comptes')], ['HLEN', cle('alertes')], ['HEXISTS', cle('equipe'), idAbonnement(corps.endpoint || corps.abonnement?.endpoint || '')]);
  const comptes = cles || [];
  // Les demandes de plus d'un an s'effacent toutes seules.
  const limite = new Date(Date.now() - 365 * 864e5).toISOString(), toutes = enObjets(demandes).map(([id, d]) => ({ id, ...d })), vieilles = toutes.filter((d) => d.le < limite);
  if (vieilles.length) await redis(['HDEL', cle('demandes'), ...vieilles.map((d) => d.id)]);
  const listes = comptes.length ? await redis(...comptes.map((id) => ['HGETALL', cle(`inscrits:${id}`)])) : [];
  const expirees = comptes.filter((_, i) => !listes[i]?.length);
  if (expirees.length) await redis(['HDEL', cle('comptes'), ...expirees]);
  return {
    actif: true, abonnes, alerteEquipe: moi === 1,
    demandes: toutes.filter((d) => d.le >= limite).sort((a, b) => a.fait - b.fait || b.le.localeCompare(a.le)),
    inscrits: Object.fromEntries(comptes.map((id, i) => [id, enObjets(listes[i]).map(([k, x]) => ({ id: k, ...x })).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))])),
  };
}

async function traiter(req, securise) {
  const manque = manques();
  const session = manque.length ? null : lireSession(req.headers.cookie);
  if (req.method === 'GET') {
    if (!session) return { configure: !manque.length, manques: manque, connecte: false };
    return { configure: true, manques: [], connecte: true, nom: session.nom, donnees: (await lireDonnees()).donnees };
  }
  if (req.method !== 'POST') throw new Refus(405, 'Méthode refusée.');
  verifierOrigine(req);
  if (manque.length) throw new Refus(503, 'L’espace équipe n’est pas encore activé.');
  const corps = await lireCorps(req);

  if (corps.action === 'connexion') {
    const nom = String(corps.nom || '').replace(/[^\p{L}\p{N} '’.]/gu, '').trim().slice(0, 40);
    if (!nom) throw new Refus(400, 'Écris ton prénom.');
    await pause(700); // freine les essais en série
    if (memoireActive()) await freiner(req, 'connexion:', 20).catch((e) => { if (e instanceof Refus) throw e; console.error(e); });
    if (!motDePasseCorrect(corps.motDePasse)) throw new Refus(401, 'Mot de passe incorrect.');
    return { cookie: creerCookie(nom, securise), connecte: true, nom, donnees: (await lireDonnees()).donnees };
  }
  if (corps.action === 'deconnexion') return { cookie: effacerCookie(securise), connecte: false };
  if (!session) throw new Refus(401, 'Ta session est terminée. Reconnecte toi.');

  if (corps.action === 'enregistrer') {
    if (corps.id !== undefined && corps.id !== null && !IDENTIFIANT.test(corps.id)) throw new Refus(400, 'Identifiant invalide.');
    const image = corps.photo ? { ...lirePhoto(corps.photo), jeton: randomBytes(4).toString('hex') } : null;
    const r = await modifier(session.nom, (d) => enregistrer(d, corps, image));
    // Date reportée : les inscriptions déjà reçues restent jusqu'à deux mois après la nouvelle date.
    if (corps.type === 'evenement' && corps.id && memoireActive()) await redis(['EXPIREAT', cle(`inscrits:${r.id}`), expiration(r.donnees.evenements.find((e) => e.id === r.id))]).catch(console.error);
    return corps.prevenir === true && memoireActive() ? { ...r, prevenus: await annoncer(corps, r) } : r;
  }
  if (corps.action === 'supprimer') {
    const r = await modifier(session.nom, (d) => supprimer(d, corps));
    if (corps.type === 'evenement' && memoireActive()) await redis(['DEL', cle(`inscrits:${corps.id}`)], ['HDEL', cle('comptes'), corps.id]).catch(console.error);
    return r;
  }
  if (['boite', 'demande', 'desinscrire', 'alerte', 'alerte-equipe'].includes(corps.action)) {
    if (!memoireActive()) { if (corps.action === 'boite') return { actif: false, demandes: [], inscrits: {}, abonnes: 0, alerteEquipe: false }; throw new Refus(503, 'Les inscriptions et les alertes ne sont pas encore activées.'); }
    return boite(corps);
  }
  if (typeof corps.action === 'string' && corps.action.startsWith('jeux-')) {
    if (!memoireActive()) return { actif: false };
    return equipeJeux(corps);
  }
  if (corps.action === 'passage') return modifier(session.nom, (d) => passage(d, corps));
  if (corps.action === 'reglages') {
    const noms = { annonce: 'l’annonce', campagne: 'la collecte', chiffres: 'les chiffres' };
    return modifier(session.nom, (d) => {
      const r = lireReglages(corps.reglages && typeof corps.reglages === 'object' ? corps.reglages : {}, d), cles = Object.keys(r);
      if (!cles.length) throw new Refus(400, 'Rien à modifier.');
      Object.assign(d, r);
      return { message: `Met à jour ${cles.map((k) => noms[k]).join(' et ')}` };
    });
  }
  throw new Refus(400, 'Action inconnue.');
}

export default function handler(req, res) {
  const securise = !/^(localhost|127\.0\.0\.1)(:|$)/.test(req.headers.host || '');
  return repondre(res, () => traiter(req, securise), (e) => {
    if (e instanceof ConflitGitHub) return [409, { erreur: 'Quelqu’un publie en même temps que toi. Réessaie dans un instant.' }];
    console.error(e);
    return [502, { erreur: [401, 403, 404].includes(e.code)
      ? 'GitHub refuse l’accès. Le jeton JP_GITHUB_TOKEN est expiré ou n’a pas le droit d’écrire dans le dépôt.'
      : 'La publication n’a pas fonctionné. Réessaie dans un instant.' }];
  });
}
