// Espace équipe de l'appli : connexion et publication.
//   GET  /api/admin/          → { configure, manques, connecte, nom, donnees? }
//   POST /api/admin/          → { action: connexion | deconnexion | enregistrer | supprimer | passage | reglages, … }
// Réglages Vercel : JP_ADMIN_MOT_DE_PASSE et JP_GITHUB_TOKEN (voir APPLI.md).
import { randomBytes } from 'node:crypto';
import { ErreurSaisie, IDENTIFIANT, collection, lirePhoto, lireReglages, slug } from './_lib/regles.mjs';
import { ConflitGitHub, lireFichier, publier, tete } from './_lib/github.mjs';
import { calendrier, pagePartage } from './_lib/rendu.mjs';
import { creerCookie, effacerCookie, lireSession, manques, motDePasseCorrect } from './_lib/session.mjs';

const FICHIER = 'public/donnees/app.json';
const CORPS_MAX = 4.4 * 1024 * 1024;

class Refus extends Error { constructor(code, message) { super(message); this.code = code; } }

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function lireCorps(req) {
  let c;
  try { c = req.body; } catch { throw new Refus(400, 'Demande illisible.'); } // Vercel lit le JSON ici
  if (c === undefined) {
    const morceaux = []; let poids = 0;
    for await (const m of req) {
      poids += m.length;
      if (poids > CORPS_MAX) throw new Refus(413, 'L’envoi est trop lourd.');
      morceaux.push(m);
    }
    c = Buffer.concat(morceaux).toString();
  }
  if (Buffer.isBuffer(c)) c = c.toString();
  if (typeof c === 'string') { try { c = JSON.parse(c); } catch { throw new Refus(400, 'Demande illisible.'); } }
  if (!c || typeof c !== 'object' || Array.isArray(c)) throw new Refus(400, 'Demande illisible.');
  return c;
}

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
  if (c.cle === 'lieux') donnees.carteMaj = new Date().toISOString().slice(0, 10);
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
  if (c.cle === 'lieux') donnees.carteMaj = new Date().toISOString().slice(0, 10);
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
  donnees.carteMaj = new Date().toISOString().slice(0, 10);
  for (const c of donnees.chiffres) {
    if (c.id === 'graines') c.nombre += graines;
    if (c.id === 'evenements') c.nombre += sorties;
  }
  return { id, message: `Passage des artistes : ${lieu.nom}` };
}

async function traiter(req, securise) {
  const manque = manques();
  const session = manque.length ? null : lireSession(req.headers.cookie);
  if (req.method === 'GET') {
    if (!session) return { configure: !manque.length, manques: manque, connecte: false };
    return { configure: true, manques: [], connecte: true, nom: session.nom, donnees: (await lireDonnees()).donnees };
  }
  if (req.method !== 'POST') throw new Refus(405, 'Méthode refusée.');
  // Seule l'appli elle même peut envoyer cette demande.
  const origine = req.headers.origin;
  if (req.headers['x-jp-appli'] !== '1' || (origine && URL.parse(origine)?.host !== req.headers.host)) throw new Refus(403, 'Demande refusée.');
  if (manque.length) throw new Refus(503, 'L’espace équipe n’est pas encore activé.');
  const corps = await lireCorps(req);

  if (corps.action === 'connexion') {
    const nom = String(corps.nom || '').replace(/[^\p{L}\p{N} '’.]/gu, '').trim().slice(0, 40);
    if (!nom) throw new Refus(400, 'Écris ton prénom.');
    await pause(700); // freine les essais en série
    if (!motDePasseCorrect(corps.motDePasse)) throw new Refus(401, 'Mot de passe incorrect.');
    return { cookie: creerCookie(nom, securise), connecte: true, nom, donnees: (await lireDonnees()).donnees };
  }
  if (corps.action === 'deconnexion') return { cookie: effacerCookie(securise), connecte: false };
  if (!session) throw new Refus(401, 'Ta session est terminée. Reconnecte toi.');

  if (corps.action === 'enregistrer') {
    if (corps.id !== undefined && corps.id !== null && !IDENTIFIANT.test(corps.id)) throw new Refus(400, 'Identifiant invalide.');
    const image = corps.photo ? { ...lirePhoto(corps.photo), jeton: randomBytes(4).toString('hex') } : null;
    return modifier(session.nom, (d) => enregistrer(d, corps, image));
  }
  if (corps.action === 'supprimer') return modifier(session.nom, (d) => supprimer(d, corps));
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

export default async function handler(req, res) {
  const securise = !/^(localhost|127\.0\.0\.1)(:|$)/.test(req.headers.host || '');
  let code = 200, sortie;
  try {
    sortie = await traiter(req, securise);
  } catch (e) {
    if (e instanceof Refus) { code = e.code; sortie = { erreur: e.message }; }
    else if (e instanceof ErreurSaisie) { code = 400; sortie = { erreur: e.message }; }
    else if (e instanceof ConflitGitHub) { code = 409; sortie = { erreur: 'Quelqu’un publie en même temps que toi. Réessaie dans un instant.' }; }
    else {
      console.error(e);
      code = 502;
      sortie = { erreur: e.code === 401 || e.code === 403 || e.code === 404
        ? 'GitHub refuse l’accès. Le jeton JP_GITHUB_TOKEN est expiré ou n’a pas le droit d’écrire dans le dépôt.'
        : 'La publication n’a pas fonctionné. Réessaie dans un instant.' };
    }
  }
  const { cookie, ...reponse } = sortie;
  if (cookie) res.setHeader('Set-Cookie', cookie);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.statusCode = code;
  res.end(JSON.stringify(reponse));
}
