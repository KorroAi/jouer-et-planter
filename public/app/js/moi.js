// Ce que la personne garde sur son téléphone : ses événements et ses coordonnées, pour ne pas les réécrire.
const CLE = 'jp:moi';
const VIDE = () => ({ nom: '', contact: '', commune: '', jeton: '', evenements: {}, vus: null, alertes: false, alertesEquipe: false, alertesLe: '', parrain: '' });

function lire() {
  try {
    const d = JSON.parse(localStorage.getItem(CLE));
    if (!d || typeof d !== 'object') return VIDE();
    const v = { ...VIDE(), ...d };
    if (!v.evenements || typeof v.evenements !== 'object') v.evenements = {};
    return v;
  } catch { return VIDE(); }
}
let etat = lire();
const abonnes = new Set();

export const moi = () => etat;
export const surMoi = (f) => abonnes.add(f);
/** Applique un changement et l'enregistre. Rend false si le téléphone refuse d'enregistrer. */
export function changer(f, { silencieux = false } = {}) {
  f(etat);
  let ok = true;
  try { localStorage.setItem(CLE, JSON.stringify(etat)); } catch { ok = false; }
  if (!silencieux) abonnes.forEach((g) => g(etat));
  return ok;
}
export function toutEffacer() { changer((m) => { const { vus, alertes, alertesEquipe } = m; Object.assign(m, VIDE(), { vus, alertes, alertesEquipe }); }); }

// Un autre onglet a changé quelque chose
addEventListener('storage', (e) => { if (e.key === CLE) { etat = lire(); abonnes.forEach((g) => g(etat)); } });

/** Un numéro au hasard, propre à ce téléphone : il permet de modifier ou d'annuler sa propre inscription. */
export function monJeton() {
  if (!etat.jeton) changer((m) => { m.jeton = [...crypto.getRandomValues(new Uint8Array(18))].map((n) => n.toString(16).padStart(2, '0')).join(''); }, { silencieux: true });
  return etat.jeton;
}

const COPIE = ['id', 'titre', 'type', 'debut', 'fin', 'lieu', 'commune', 'statut', 'photo'];
const copie = (e) => Object.fromEntries(COPIE.map((k) => [k, e[k]]));

/** `reponse` : ce que la personne a dit { personnes, aide, trajet, places, commune, mot }, ou null pour retirer. */
export const garderReponse = (e, reponse) => changer((m) => { if (reponse) m.evenements[e.id] = { ...reponse, copie: copie(e) }; else delete m.evenements[e.id]; });
export const reponse = (id) => etat.evenements[id] || null;
export const oublier = (id) => changer((m) => { delete m.evenements[id]; });

/** Mes événements avec leur version à jour. `change` : la date ou le lieu a bougé depuis ma réponse. */
export function mesEvenements(donnees) {
  return Object.entries(etat.evenements).filter(([, r]) => r.copie).map(([id, r]) => {
    const e = donnees.evenements.find((x) => x.id === id);
    return { ...(e || r.copie), id, disparu: !e, change: !!e && ['debut', 'lieu', 'commune'].some((k) => (e[k] || '') !== (r.copie[k] || '')) };
  }).sort((a, b) => a.debut.localeCompare(b.debut));
}
export function vuChangement(e) { changer((m) => { if (m.evenements[e.id]) m.evenements[e.id].copie = copie(e); }, { silencieux: true }); }

/* ---------- Nouveautés depuis la dernière visite ---------- */
const ids = (d) => ({ actus: d.actus.map((a) => a.id), evenements: d.evenements.map((e) => e.id) });
export function preparerVus(d) { if (!etat.vus) changer((m) => { m.vus = ids(d); }, { silencieux: true }); }
export const estNouveau = (quoi, id) => !!etat.vus && !etat.vus[quoi].includes(id);
export const nouveautes = (quoi, d) => d[quoi].filter((x) => estNouveau(quoi, x.id)).length;
export function marquerVu(quoi, id) {
  if (!estNouveau(quoi, id)) return;
  changer((m) => { m.vus[quoi].push(id); }, { silencieux: true });
}
