// Les jeux de l'appli, côté visiteurs (voir _lib/jeux.mjs).
//   GET  /api/jeux/           → l'état public des cinq jeux
//   GET  /api/jeux/?photo=id  → une photo du concours
//   POST /api/jeux/           → { action: moi | jouer | sonner | partir | voter | planter | aimer | photo, jeton, … }
import { Refus, lireCorps, repondre, verifierOrigine } from './_lib/http.mjs';
import { memoireActive } from './_lib/memoire.mjs';
import { lireSession, manques } from './_lib/session.mjs';
import { etatPublic, image, jouer } from './_lib/jeux.mjs';
import { freiner } from './public.mjs';

async function traiter(req) {
  if (req.method === 'GET') return memoireActive() ? { ...(await etatPublic()), cache: 'public, max-age=0, s-maxage=20, stale-while-revalidate=60' } : { actif: false };
  if (req.method !== 'POST') throw new Refus(405, 'Méthode refusée.');
  verifierOrigine(req);
  if (!memoireActive()) throw new Refus(503, 'Les jeux ne sont pas encore ouverts.');
  const c = await lireCorps(req);
  if (c.action === 'photo') await freiner(req, 'photo:', 15); else if (c.action !== 'moi') await freiner(req, 'jeux:', 100);
  return jouer(c);
}

export default async function handler(req, res) {
  const id = new URL(req.url, 'http://x').searchParams.get('photo');
  if (req.method !== 'GET' || !id || !memoireActive()) return repondre(res, () => traiter(req));
  const equipe = !manques().length && !!lireSession(req.headers.cookie);
  const p = await image(id, equipe).catch((e) => { console.error(e); return null; });
  res.statusCode = p ? 200 : 404;
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', p ? 'image/jpeg' : 'text/plain');
  res.setHeader('Cache-Control', p?.publique ? 'public, max-age=3600' : 'no-store');
  return res.end(p ? p.octets : '');
}
