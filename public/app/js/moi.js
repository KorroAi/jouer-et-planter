// Ce que la personne garde sur son téléphone. Rien n'est envoyé à l'association.
const CLE = 'jp:moi';
const VIDE = () => ({ prenom: '', evenements: {}, plantations: [], dons: [], vus: null, installe: false });

function lire() {
  try {
    const d = JSON.parse(localStorage.getItem(CLE));
    if (!d || typeof d !== 'object') return VIDE();
    const v = { ...VIDE(), ...d };
    if (!Array.isArray(v.plantations)) v.plantations = [];
    if (!Array.isArray(v.dons)) v.dons = [];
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
export function toutEffacer() { changer((m) => { const vus = m.vus; Object.assign(m, VIDE(), { vus }); }); }

// Un autre onglet a changé quelque chose
addEventListener('storage', (e) => { if (e.key === CLE) { etat = lire(); abonnes.forEach((g) => g(etat)); } });

const COPIE = ['id', 'titre', 'type', 'debut', 'fin', 'lieu', 'commune', 'statut'];
const copie = (e) => Object.fromEntries(COPIE.map((k) => [k, e[k]]));

/** statut : 'viens', 'interesse' ou null pour retirer. */
export function repondre(e, statut) {
  return changer((m) => { if (statut) m.evenements[e.id] = { statut, copie: copie(e) }; else delete m.evenements[e.id]; });
}
export const reponse = (id) => etat.evenements[id]?.statut || null;

/** Mes événements avec leur version à jour. `change` : la date ou le lieu a bougé depuis ma réponse. */
export function mesEvenements(donnees) {
  return Object.entries(etat.evenements).map(([id, r]) => {
    const e = donnees.evenements.find((x) => x.id === id);
    return { ...(e || r.copie), id, disparu: !e, reponse: r.statut, change: !!e && ['debut', 'lieu', 'commune'].some((k) => (e[k] || '') !== (r.copie[k] || '')) };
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

/* ---------- Plantations ---------- */
export const ETAPES = [
  { id: 'seme', nom: 'Semé', suite: 'Ça lève !' }, { id: 'leve', nom: 'Levé', suite: 'C’est en fleur !' },
  { id: 'fleuri', nom: 'En fleur', suite: 'J’ai récolté !' }, { id: 'recolte', nom: 'Récolté', suite: null },
];
export const etape = (p) => Math.max(0, ETAPES.findIndex((e) => e.id === p.etape));
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
