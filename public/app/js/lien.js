// Le lien direct avec l'équipe : inscriptions, demandes et alertes sur le téléphone.
import { changer, moi } from './moi.js';

const API = '/api/public/';
let etat = { actif: false, cle: null, comptes: {} }, connu = false;
const abonnes = new Set();
export const surLien = (f) => abonnes.add(f);
/** Vrai quand l'équipe a activé la réception directe (sinon les messages partent par email). */
export const direct = () => etat.actif;
export const combien = (id) => etat.comptes[id] || 0;

export async function lireLien() {
  try {
    const r = await fetch(API, { cache: 'no-store' }); if (!r.ok) return;
    const n = await r.json(), change = JSON.stringify(n) !== JSON.stringify(etat);
    etat = n; connu = true; if (change) abonnes.forEach((f) => f());
  } catch { /* hors connexion : on garde ce qu'on sait */ }
}
/** À appeler avant un envoi : au démarrage sans réseau, on ne sait pas encore si l'équipe reçoit en direct. */
export async function assurerLien() { if (!connu) await lireLien(); return connu; }
export async function poster(url, corps) {
  let r, j;
  try { r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-JP-Appli': '1' }, body: JSON.stringify(corps) }); } catch { throw new Error('Pas de connexion. Réessaie quand tu as du réseau.'); }
  try { j = await r.json(); } catch { throw new Error('L’envoi n’a pas marché. Réessaie dans un instant.'); }
  if (!r.ok) throw new Error(j.erreur || 'L’envoi n’a pas marché. Réessaie dans un instant.');
  return j;
}
export async function envoyer(corps) {
  const j = await poster(API, corps);
  if (corps.evenement && j.total !== undefined) etat.comptes = { ...etat.comptes, [corps.evenement]: j.total };
  return j;
}

/* ---------- Alertes ---------- */
export const installee = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const iOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const recepteur = async () => { try { return (await navigator.serviceWorker.getRegistration('/app/'))?.pushManager || null; } catch { return null; } };
export async function abonnementActuel() {
  if (!('Notification' in window) || Notification.permission !== 'granted') return null;
  return (await (await recepteur())?.getSubscription()) || null;
}
/** « active », « possible », « installer » (iPhone : il faut d'abord installer l'appli), « bloquee » ou « impossible ». */
export async function etatAlertes() {
  if (!etat.actif) return 'impossible';
  if (iOS() && !installee()) return 'installer';
  if (!('Notification' in window) || !(await recepteur())) return 'impossible';
  if (Notification.permission === 'denied') return 'bloquee';
  return moi().alertes && (await abonnementActuel()) ? 'active' : 'possible';
}
/** Demande l'autorisation puis abonne ce téléphone. Rend l'abonnement, ou null si la personne refuse. */
export async function abonner() {
  if ((await Notification.requestPermission()) !== 'granted') return null;
  const p = (await navigator.serviceWorker.ready).pushManager, cle = Uint8Array.from(atob(etat.cle.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  let a = await p.getSubscription();
  if (a && a.options.applicationServerKey && String(new Uint8Array(a.options.applicationServerKey)) !== String(cle)) { await a.unsubscribe(); a = null; }
  return a || p.subscribe({ userVisibleOnly: true, applicationServerKey: cle });
}
export async function activerAlertes() {
  const a = await abonner(); if (!a) return false;
  await envoyer({ action: 'alerter', abonnement: a.toJSON(), evenements: Object.keys(moi().evenements) });
  changer((m) => { m.alertes = true; m.alertesLe = new Date().toISOString().slice(0, 10); }, { silencieux: true });
  return true;
}
export async function arreterAlertes() {
  const a = await abonnementActuel();
  if (a) await envoyer({ action: 'taire', endpoint: a.endpoint });
  changer((m) => { m.alertes = false; }, { silencieux: true });
  if (a && !moi().alertesEquipe) await a.unsubscribe(); // l'équipe se sert du même abonnement
}
/** Le rappel de la veille suit mes réponses : on les signale si les alertes sont actives. */
/** Un téléphone peut perdre son abonnement tout seul : on le renouvelle une fois par jour. */
export async function entretenirAlertes() {
  if (!moi().alertes || !etat.actif || moi().alertesLe === new Date().toISOString().slice(0, 10) || !('Notification' in window) || Notification.permission !== 'granted') return;
  await activerAlertes().catch(() => {});
}
export async function suivreMesEvenements() {
  if (!moi().alertes) return;
  const a = await abonnementActuel(); if (a && etat.actif) await envoyer({ action: 'alerter', abonnement: a.toJSON(), evenements: Object.keys(moi().evenements) }).catch(() => {});
}
