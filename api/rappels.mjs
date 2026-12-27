// Appelé chaque matin par Vercel (crons de vercel.json) : prévient la veille les personnes qui ont dit « J'y vais ».
// Le lundi, il tire aussi au sort le lot de la semaine (_lib/jeux.mjs).
// Sans danger si quelqu'un d'autre l'appelle : chaque rappel ne part qu'une fois.
import { repondre } from './_lib/http.mjs';
import { cle, memoireActive, redis } from './_lib/memoire.mjs';
import { prevenir } from './_lib/alertes.mjs';
import { tiragesEnAttente } from './_lib/jeux.mjs';
import { aParis, contenuPublie, enClair } from './_lib/contenu.mjs';

async function traiter() {
  if (!memoireActive()) return { rappels: 0 };
  const tirages = await tiragesEnAttente().catch((e) => { console.error(e); return 0; }); // une panne ici ne doit pas bloquer les rappels
  const demain = aParis(new Date(Date.now() + 864e5)).slice(0, 10);
  let rappels = 0;
  for (const e of (await contenuPublie()).evenements.filter((x) => x.debut.slice(0, 10) === demain && x.statut !== 'annule')) {
    const [premier] = await redis(['SET', cle(`rappel:${e.id}:${demain}`), '1', 'NX', 'EX', 3 * 86400]);
    if (premier) rappels += await prevenir('alertes', { titre: `Demain : ${e.titre}`, texte: [enClair(e.debut), e.lieu, e.commune].filter(Boolean).join(', '), lien: `/app/#/evenement/${e.id}` }, (a) => a.evenements?.includes(e.id));
  }
  return { rappels, tirages };
}
export default (req, res) => repondre(res, traiter);
