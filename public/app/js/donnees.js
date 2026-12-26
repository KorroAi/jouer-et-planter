// Le contenu publié par l'équipe (/donnees/app.json), partagé avec le site.
const CLE = 'jp:contenu', URL_DONNEES = '/donnees/app.json';

let contenu = null, horsLigne = false, luLe = 0;
const abonnes = new Set();

export const donnees = () => contenu;
export const estHorsLigne = () => horsLigne;
export const surContenu = (f) => abonnes.add(f);

const valide = (d) => d && Array.isArray(d.evenements) && Array.isArray(d.actus) && Array.isArray(d.lieux) && Array.isArray(d.besoins) && Array.isArray(d.chiffres) && d.categories;

/** Remplace le contenu, sauf s'il est plus ancien que celui déjà affiché (publication en cours de mise en ligne). */
export function installer(d) {
  if (!valide(d) || (contenu && d.maj < contenu.maj)) return false;
  const change = !contenu || d.maj !== contenu.maj;
  contenu = d;
  try { localStorage.setItem(CLE, JSON.stringify(d)); } catch { /* stockage plein ou refusé */ }
  if (change) abonnes.forEach((f) => f(d));
  return change;
}

export async function lireEnLigne() {
  const r = await fetch(URL_DONNEES, { cache: 'no-cache' });
  if (!r.ok) throw new Error('contenu ' + r.status);
  const d = await r.json();
  if (!valide(d)) throw new Error('contenu illisible');
  return { d, copie: r.headers.get('x-jp-copie') === '1' };
}

export async function charger({ force = false } = {}) {
  if (!force && contenu && Date.now() - luLe < 60000) return contenu;
  const avant = horsLigne;
  try {
    const { d, copie } = await lireEnLigne();
    horsLigne = copie; luLe = Date.now();
    installer(d);
  } catch (e) {
    horsLigne = true;
    if (!contenu) {
      let d = null;
      try { d = JSON.parse(localStorage.getItem(CLE)); } catch { /* rien en mémoire */ }
      if (!valide(d)) throw e;
      installer(d);
    }
  }
  if (avant !== horsLigne) abonnes.forEach((f) => f(contenu));
  return contenu;
}

/** Les lieux de la carte, avec les fêtes de l'agenda ajoutées toutes seules. */
export function lieux(d = contenu) {
  const l = d.lieux.map((x) => ({ ...x, cat: [...x.cat] })), cle = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  for (const e of d.evenements) {
    if (e.type !== 'fete' || e.statut === 'annule' || e.lat === undefined || !d.categories.fetes) continue;
    const deja = l.find((x) => cle(x.nom) === cle(e.commune));
    if (!deja) l.push({ id: `fete-${e.id}`, nom: e.commune, lat: e.lat, lng: e.lng, cat: ['fetes'] });
    else if (!deja.cat.includes('fetes')) deja.cat.push('fetes');
  }
  return l;
}

export const evenement = (id) => contenu.evenements.find((e) => e.id === id);
export const actu = (id) => contenu.actus.find((e) => e.id === id);
