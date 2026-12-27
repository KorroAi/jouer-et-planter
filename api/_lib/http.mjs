// Ce que toutes les adresses /api/ ont en commun.
import { ErreurSaisie } from './regles.mjs';

const CORPS_MAX = 4.4 * 1024 * 1024;
export class Refus extends Error { constructor(code, message) { super(message); this.code = code; } }

export async function lireCorps(req) {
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

/** Seule l'appli elle même peut envoyer une demande. */
export function verifierOrigine(req) {
  const origine = req.headers.origin;
  if (req.headers['x-jp-appli'] !== '1' || (origine && URL.parse(origine)?.host !== req.headers.host)) throw new Refus(403, 'Demande refusée.');
}

/** Lance le traitement et répond toujours en JSON. `traduire` donne un message clair aux erreurs prévues. */
export async function repondre(res, traitement, traduire = () => null) {
  let code = 200, sortie;
  try { sortie = await traitement(); } catch (e) {
    if (e instanceof Refus) { code = e.code; sortie = { erreur: e.message }; }
    else if (e instanceof ErreurSaisie) { code = 400; sortie = { erreur: e.message }; }
    else {
      const t = traduire(e);
      if (!t) console.error(e);
      [code, sortie] = t || [502, { erreur: 'Ça n’a pas fonctionné. Réessaie dans un instant.' }];
    }
  }
  const { cookie, cache = 'no-store', ...reponse } = sortie;
  if (cookie) res.setHeader('Set-Cookie', cookie);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', cache);
  res.statusCode = code;
  res.end(JSON.stringify(reponse));
}
