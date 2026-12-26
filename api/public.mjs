// Ce que les visiteurs de l'appli envoient à l'équipe.
//   GET  /api/public/ → { actif, cle, comptes }
//   POST /api/public/ → { action: inscrire | desinscrire | demande | alerter | taire, … }
// Rien n'est gardé tant que la mémoire Upstash n'est pas branchée dans Vercel (voir APPLI.md).
import { createHash, randomUUID } from 'node:crypto';
import { IDENTIFIANT, JETON, lireDemande, lireInscription } from './_lib/regles.mjs';
import { Refus, lireCorps, repondre, verifierOrigine } from './_lib/http.mjs';
import { cle, enObjets, expiration, memoireActive, redis } from './_lib/memoire.mjs';
import { abonnementValide, cles, idAbonnement, prevenir } from './_lib/alertes.mjs';
import { contenuPublie, finie } from './_lib/contenu.mjs';

const NOMS = { benevole: 'Nouveau bénévole', commune: 'Une commune veut une fête', artiste: 'Un artiste veut jouer', besoin: 'Quelqu’un peut aider', message: 'Nouveau message' };
const discret = (p) => p.catch((e) => { console.error(e); }); // l'alerte à l'équipe ne doit jamais bloquer une inscription

/** Au plus 100 envois par heure et par connexion (un village ou un opérateur mobile partage souvent la même). L'adresse n'est gardée que sous forme d'empreinte, une heure. */
export async function freiner(req, quoi = '', max = 100) {
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0], heure = new Date().toISOString().slice(0, 13);
  const k = cle(`frein:${quoi}${createHash('sha256').update(`${process.env.JP_GITHUB_TOKEN}${ip}${heure}`).digest('base64url')}`);
  const [n] = await redis(['INCR', k], ['EXPIRE', k, 3600]);
  if (n > max) throw new Refus(429, 'Trop d’essais d’un coup. Réessaie dans une heure.');
}

export async function recompter(id) {
  const [valeurs] = await redis(['HVALS', cle(`inscrits:${id}`)]);
  const n = (valeurs || []).reduce((s, v) => s + JSON.parse(v).personnes, 0);
  await redis(n ? ['HSET', cle('comptes'), id, n] : ['HDEL', cle('comptes'), id]);
  return n;
}

async function traiter(req) {
  if (req.method === 'GET') {
    if (!memoireActive()) return { actif: false, comptes: {} };
    const [comptes] = await redis(['HGETALL', cle('comptes')]);
    return { actif: true, cle: (await cles()).publique, comptes: Object.fromEntries(enObjets(comptes)) };
  }
  if (req.method !== 'POST') throw new Refus(405, 'Méthode refusée.');
  verifierOrigine(req);
  if (!memoireActive()) throw new Refus(503, 'L’envoi direct n’est pas encore activé.');
  const c = await lireCorps(req);
  await freiner(req);

  if (c.action === 'inscrire' || c.action === 'desinscrire') {
    if (!IDENTIFIANT.test(c.evenement) || !JETON.test(c.jeton)) throw new Refus(400, 'Demande illisible.');
    const k = cle(`inscrits:${c.evenement}`);
    if (c.action === 'desinscrire') { await redis(['HDEL', k, c.jeton]); return { total: await recompter(c.evenement) }; }
    const e = (await contenuPublie()).evenements.find((x) => x.id === c.evenement);
    if (!e) throw new Refus(404, 'Cet événement n’est plus dans l’agenda.');
    if (e.statut === 'annule') throw new Refus(409, 'Cet événement est annulé.');
    if (finie(e)) throw new Refus(409, 'Cet événement est terminé.');
    const i = lireInscription(c), [avant, taille] = await redis(['HGET', k, c.jeton], ['HLEN', k]);
    if (!avant && taille >= 3000) throw new Refus(409, 'La liste est pleine.');
    // Effacé tout seul deux mois après l'événement
    await redis(['HSET', k, c.jeton, JSON.stringify({ ...i, le: new Date().toISOString() })], ['EXPIREAT', k, expiration(e)]);
    const total = await recompter(e.id);
    if (!avant) await discret(prevenir('equipe', { titre: `${i.nom} vient à ${e.titre}`, texte: `${i.personnes > 1 ? `À ${i.personnes}. ` : ''}${i.aide ? 'Propose son aide. ' : ''}Total : ${total}.`, lien: `/app/#/equipe/inscrits/${e.id}` }));
    return { total };
  }
  if (c.action === 'demande') {
    if (c.siteweb) return { recu: true }; // champ caché : seul un robot le remplit
    const d = lireDemande(c), [taille] = await redis(['HLEN', cle('demandes')]);
    if (taille >= 2000) throw new Refus(503, `La boîte est pleine. Écris nous par email.`);
    await redis(['HSET', cle('demandes'), randomUUID(), JSON.stringify({ ...d, le: new Date().toISOString(), fait: false })]);
    await discret(prevenir('equipe', { titre: NOMS[d.type], texte: [d.nom, d.commune, d.besoin || d.mot].filter(Boolean).join(', '), lien: '/app/#/equipe/demandes' }));
    return { recu: true };
  }
  if (c.action === 'alerter') {
    if (!abonnementValide(c.abonnement)) throw new Refus(400, 'Ce téléphone ne peut pas recevoir d’alertes.');
    const { endpoint, keys: { p256dh, auth } } = c.abonnement;
    const evenements = (Array.isArray(c.evenements) ? c.evenements : []).filter((x) => typeof x === 'string' && IDENTIFIANT.test(x)).slice(0, 100);
    await redis(['HSET', cle('alertes'), idAbonnement(endpoint), JSON.stringify({ endpoint, keys: { p256dh, auth }, evenements })]);
    return { actif: true };
  }
  if (c.action === 'taire') { await redis(['HDEL', cle('alertes'), idAbonnement(c.endpoint)]); return { actif: false }; }
  throw new Refus(400, 'Action inconnue.');
}

export default (req, res) => repondre(res, () => traiter(req));
