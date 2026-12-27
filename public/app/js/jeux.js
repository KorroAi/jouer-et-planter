// L'état des jeux : ce que tout le monde voit, et ce que cette personne a déjà fait.
import { poster } from './lien.js';
import { changer, moi, monJeton } from './moi.js';

const API = '/api/jeux/';
let etat = { actif: false }, perso = {};
const abonnes = new Set();
export const surJeux = (f) => abonnes.add(f);
export const jeux = () => etat;
export const monJeu = () => perso;
/** Le lot de la semaine, si l'équipe en a mis un. */
export const lotDuMoment = () => (etat.actif && etat.semaine.lot ? etat.semaine : null);

function poser(e, p = perso) {
  const change = JSON.stringify([e, p]) !== JSON.stringify([etat, perso]);
  etat = e; perso = p; if (change) abonnes.forEach((f) => f());
}
export async function lireJeux() {
  try { const r = await fetch(API); if (r.ok) poser(await r.json()); } catch { /* hors connexion : on garde ce qu'on sait */ }
}
export async function envoyerJeu(action, corps = {}) {
  const r = await poster(API, { action, jeton: monJeton(), ...corps });
  poser(r.jeux, r.moi); return r.moi;
}
/** Mes chances et mes votes. Inutile de demander si la personne n'a encore rien fait sur ce téléphone. */
export async function lirePerso() { if (etat.actif && moi().jeton) await envoyerJeu('moi').catch(() => {}); }
/** Quelqu'un arrive avec le lien d'un ami : on garde son code sur ce téléphone. */
export const garderParrain = (code) => { if (/^[a-z2-9]{6}$/.test(code || '')) changer((m) => { m.parrain = code; }, { silencieux: true }); };
