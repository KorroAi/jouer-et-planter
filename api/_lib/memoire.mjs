// Mémoire privée de l'appli (Upstash Redis, branché depuis l'onglet Storage de Vercel).
// Elle garde ce qui ne doit jamais aller dans le dépôt public : inscriptions, demandes et abonnements aux alertes.
const adresse = () => process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const jeton = () => process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
export const memoireActive = () => !!(adresse() && jeton());

/** Les aperçus Vercel ont leur propre rangement : un essai ne touche jamais les vraies inscriptions. */
export const cle = (nom) => `jp:${process.env.VERCEL_ENV || 'local'}:${nom}`;

/** Envoie plusieurs commandes d'un coup et rend leurs résultats. */
export async function redis(...commandes) {
  const r = await fetch(`${adresse().replace(/\/$/, '')}/pipeline`, {
    method: 'POST', headers: { Authorization: `Bearer ${jeton()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(commandes.map((c) => c.map(String))), signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error(`mémoire : ${r.status}`);
  return (await r.json()).map((x) => { if (x.error) throw new Error(`mémoire : ${x.error}`); return x.result; });
}

/** Les inscriptions s'effacent toutes seules deux mois après l'événement. */
export const expiration = (e) => Math.floor(Date.parse(`${(e.fin || e.debut)}:00Z`) / 1000) + 60 * 86400;

/** HGETALL rend une liste [champ, valeur, champ, valeur…]. */
export function enObjets(liste) {
  const l = [];
  for (let i = 0; i < (liste || []).length; i += 2) { try { l.push([liste[i], JSON.parse(liste[i + 1])]); } catch { /* valeur abîmée : ignorée */ } }
  return l;
}
