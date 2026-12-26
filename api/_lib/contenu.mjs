// Le contenu publié (public/donnees/app.json), livré avec les fonctions à chaque mise en ligne (voir vercel.json).
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export async function contenuPublie() {
  if (process.env.JP_CONTENU_URL) return (await fetch(process.env.JP_CONTENU_URL)).json(); // aperçu local
  return JSON.parse(await readFile(join(process.cwd(), 'public/donnees/app.json'), 'utf8'));
}
/** Date et heure de Paris, « 2027-06-05T11:00 », quel que soit le fuseau du serveur. */
export const aParis = (d = new Date()) => d.toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }).slice(0, 16).replace(' ', 'T');
export const finie = (e, maintenant = aParis()) => (e.fin || `${e.debut.slice(0, 10)}T23:59`) < maintenant;
export const enClair = (m) => `${new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${m}:00Z`))} à ${Number(m.slice(11, 13))} h${m.slice(14) === '00' ? '' : ` ${m.slice(14)}`}`;
