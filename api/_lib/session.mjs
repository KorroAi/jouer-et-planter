// Connexion de l'équipe : un mot de passe commun, puis un cookie signé que le navigateur ne peut pas lire.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

const DUREE = 30 * 24 * 3600;
const COOKIE = 'jp_admin';
export const LONGUEUR_MIN = 12;

const empreinte = (t) => createHash('sha256').update(t).digest();
// Changer le mot de passe (ou le jeton GitHub) déconnecte tout le monde.
const cle = () => empreinte(`jp-session\n${process.env.JP_ADMIN_MOT_DE_PASSE}\n${process.env.JP_GITHUB_TOKEN}`);
const signer = (t) => createHmac('sha256', cle()).update(t).digest('base64url');

/** Ce qu'il manque dans les réglages Vercel. Liste vide : tout est prêt. */
export function manques() {
  const m = [];
  if (!process.env.JP_ADMIN_MOT_DE_PASSE) m.push('JP_ADMIN_MOT_DE_PASSE');
  else if (process.env.JP_ADMIN_MOT_DE_PASSE.length < LONGUEUR_MIN) m.push('JP_ADMIN_MOT_DE_PASSE (12 caractères au minimum)');
  if (!process.env.JP_GITHUB_TOKEN) m.push('JP_GITHUB_TOKEN');
  return m;
}

export const motDePasseCorrect = (v) => typeof v === 'string' && v.length <= 200 && timingSafeEqual(empreinte(v), empreinte(process.env.JP_ADMIN_MOT_DE_PASSE));

export function creerCookie(nom, securise) {
  const charge = Buffer.from(JSON.stringify({ nom, fin: Math.floor(Date.now() / 1000) + DUREE })).toString('base64url');
  return entete(`${charge}.${signer(charge)}`, DUREE, securise);
}
export const effacerCookie = (securise) => entete('', 0, securise);
const entete = (v, age, securise) => `${COOKIE}=${v}; Path=/api/; HttpOnly; SameSite=Strict; Max-Age=${age}${securise ? '; Secure' : ''}`;

export function lireSession(cookies = '') {
  const v = cookies.split(';').map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  if (!v) return null;
  const [charge, signature, reste] = v.split('.');
  if (!charge || !signature || reste !== undefined) return null;
  const a = Buffer.from(signature), b = Buffer.from(signer(charge));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const s = JSON.parse(Buffer.from(charge, 'base64url').toString());
    return s.fin > Date.now() / 1000 ? { nom: String(s.nom) } : null;
  } catch { return null; }
}
