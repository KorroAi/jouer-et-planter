// Les cinq jeux de l'appli : lot de la semaine, chaîne de graines, village contre village, concours photo, jardins plantés.
// Tout est gratuit et sans lien avec les dons (une tombola payante demande l'autorisation du maire).
// Rien ne va dans le dépôt public : tout est dans la mémoire privée (Upstash).
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { ErreurSaisie, JETON, contact, date as lireDate, entier, lirePhoto, texte } from './regles.mjs';
import { Refus } from './http.mjs';
import { cle, enObjets, redis } from './memoire.mjs';
import { idAbonnement, prevenir } from './alertes.mjs';
import { aParis } from './contenu.mjs';

const k = (nom) => cle(`jeux:${nom}`);
const BONUS_MAX = 5, PHOTO_MAX = 500 * 1024, JOUR = 86400;
const court = (t) => createHash('sha256').update(t).digest('base64url').slice(0, 22);
const SEMAINE = /^\d{4}-\d{2}-\d{2}$/, CODE = /^[a-z2-9]{6}$/, INSEE = /^\d[\dAB]\d{3}$/, PHOTO = /^[\w-]{10,30}$/;
const lire = (v) => { try { return v ? JSON.parse(v) : null; } catch { return null; } };
const objet = (liste) => Object.fromEntries(enObjets(liste));
const prenom = (nom) => nom.replace(/[^\p{L}'’ -]/gu, '').trim().split(' ')[0].slice(0, 20) || 'Quelqu’un';

/* ---------- Les semaines : elles finissent le dimanche soir, tirage le lundi matin ---------- */
const plus = (jour, n) => new Date(Date.parse(`${jour}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
export function dimanche(maintenant = new Date()) {
  const jour = aParis(maintenant).slice(0, 10);
  return plus(jour, (7 - new Date(`${jour}T12:00:00Z`).getUTCDay()) % 7);
}

/* ---------- Réglages de l'équipe ---------- */
const DEFAUT = {
  village: { ouvert: false, enjeu: '', fin: '', manche: '1' },
  photo: { ouvert: false, theme: '', lot: '', fin: '', manche: '1', gagnant: '' },
  jardin: { ouvert: false, objectif: 0, recompense: '' },
};
const reglagesDe = (liste) => { const r = objet(liste); return Object.fromEntries(Object.entries(DEFAUT).map(([j, d]) => [j, { ...d, ...r[j] }])); };
const enCours = (r) => r.ouvert && (!r.fin || r.fin >= aParis().slice(0, 10));
const termine = (r) => !!r.ouvert && !enCours(r);
/** Les coordonnées données pour le concours photo s'effacent deux mois après sa fin. */
const effacerPhotos = (r) => ['photos', 'coeurs', 'aime'].map((n) => ['EXPIREAT', k(`${n}:${r.manche}`), Math.floor(Date.parse(`${r.fin}T12:00:00Z`) / 1000) + 60 * JOUR]);
const lireReglages = async () => reglagesDe((await redis(['HGETALL', k('reglages')]))[0]);

/* ---------- Communes : le nom vient du service public, jamais du visiteur ---------- */
async function commune(code) {
  if (typeof code !== 'string' || !INSEE.test(code)) throw new Refus(400, 'Choisis ton village dans la liste.');
  const [deja] = await redis(['HGET', k('communes'), code]);
  if (deja) return JSON.parse(deja);
  const r = await fetch(`${process.env.JP_GEO_API || 'https://geo.api.gouv.fr'}/communes/${code}?fields=nom,centre,departement`, { signal: AbortSignal.timeout(6000) });
  if (r.status === 404) throw new Refus(400, 'Ce village est introuvable.');
  if (!r.ok) throw new Error(`communes : ${r.status}`);
  const c = await r.json(), propre = (t) => String(t || '').replace(/-/g, ' ').replace(/'/g, '’');
  const v = { nom: propre(c.nom), dep: propre(c.departement?.nom), lat: c.centre.coordinates[1], lng: c.centre.coordinates[0] };
  await redis(['HSET', k('communes'), code, JSON.stringify(v)]);
  return v;
}
/** Les villages d'un classement, du plus grand au plus petit. */
async function classement(voix, combien) {
  const l = enObjets(voix).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, combien);
  if (!l.length) return [];
  const [noms] = await redis(['HMGET', k('communes'), ...l.map(([c]) => c)]);
  return l.map(([code, n], i) => ({ code, n, ...lire(noms[i]) })).filter((x) => x.nom);
}

/* ---------- Ce que tout le monde voit : jamais un contact, seulement un prénom ---------- */
export async function etatPublic() {
  const d = dimanche();
  const [lots, gagnants, joueurs, reg, chaine] = await redis(['HGETALL', k('lots')], ['HGETALL', k('gagnants')], ['HLEN', k(`tirage:${d}`)], ['HGETALL', k('reglages')], ['HGETALL', k('chaine')]);
  const r = reglagesDe(reg), v = r.village, p = r.photo;
  const [voix, semis, photos, aime] = await redis(['HGETALL', k(`voix:${v.manche}`)], ['HGETALL', k('semis')], ['HGETALL', k(`photos:${p.manche}`)], ['HGETALL', k(`aime:${p.manche}`)]);
  const meilleurs = enObjets(chaine).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 12);
  const noms = meilleurs.length ? (await redis(['HMGET', k('joueurs'), ...meilleurs.map(([id]) => id)]))[0].map(lire) : [];
  const coeurs = objet(aime), somme = (l) => enObjets(l).reduce((s, [, n]) => s + n, 0);
  return {
    actif: true,
    semaine: { fin: d, lot: objet(lots)[d] || null, joueurs },
    gagnants: enObjets(gagnants).filter(([, g]) => g.nom).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 6).map(([semaine, g]) => ({ semaine, nom: g.nom, commune: g.commune, lot: g.lot })),
    semeurs: meilleurs.map(([, n], i) => ({ nom: noms[i]?.nom, n, cache: noms[i]?.cache })).filter((x) => x.nom && !x.cache).slice(0, 5).map(({ nom, n }) => ({ nom, n })),
    village: { ouvert: enCours(v), fini: termine(v), enjeu: v.enjeu, fin: v.fin, total: somme(voix), classement: await classement(voix, 10) },
    photo: { ouvert: enCours(p), fini: termine(p), theme: p.theme, lot: p.lot, fin: p.fin, gagnant: p.gagnant, photos: enObjets(photos).filter(([, x]) => x.etat === 'ok').map(([id, x]) => ({ id, nom: prenom(x.nom), commune: x.commune, n: coeurs[id] || 0 })).sort((a, b) => b.n - a.n).slice(0, 60) },
    jardin: { ouvert: r.jardin.ouvert, objectif: r.jardin.objectif, recompense: r.jardin.recompense, total: somme(semis), lieux: await classement(semis, 400) },
  };
}

/** Ce que cette personne a déjà fait, d'après le numéro secret gardé sur son téléphone. */
async function etatPerso(id) {
  const d = dimanche(), r = await lireReglages(), avant = plus(d, -7);
  const [ici, bonus, joueur, chaine, vote, jardin, coeur, photos, gagnants] = await redis(['HGET', k(`tirage:${d}`), id], ['HGET', k(`bonus:${d}`), id], ['HGET', k('joueurs'), id], ['HGET', k('chaine'), id], ['HGET', k(`votes:${r.village.manche}`), id], ['HGET', k('jardins'), id], ['HGET', k(`coeurs:${r.photo.manche}`), id], ['HGETALL', k(`photos:${r.photo.manche}`)], ['HGETALL', k('gagnants')]);
  const mienne = enObjets(photos).find(([, x]) => x.pid === id);
  const gagne = enObjets(gagnants).find(([s, g]) => g.pid === id && s >= avant);
  const noms = [vote, jardin].filter(Boolean).length ? (await redis(['HMGET', k('communes'), vote || '', jardin || '']))[0].map((x) => lire(x)?.nom || '') : ['', ''];
  return {
    joue: !!ici, chances: ici ? 1 + Math.min(BONUS_MAX, Number(bonus || 0)) : 0, code: lire(joueur)?.code || '', chaine: Number(chaine || 0), vote: vote || '', jardin: jardin || '', voteNom: noms[0], jardinNom: noms[1], coeur: coeur || '',
    photo: mienne ? { id: mienne[0], etat: mienne[1].etat } : null, gagne: gagne ? { lot: gagne[1].lot } : null,
  };
}

/* ---------- Ce que font les visiteurs ---------- */
const accord = (c) => { if (c.accord !== true) throw new Refus(400, 'Coche la case pour accepter le règlement.'); };
/** Compte +1 et enlève l'ancien choix : une voix par téléphone, on peut changer d'avis. */
async function choisir(choix, compte, id, valeur) {
  const [avant] = await redis(['HGET', k(choix), id]);
  if (avant === valeur) return;
  await redis(['HSET', k(choix), id, valeur], ['HINCRBY', k(compte), valeur, 1], ...(avant ? [['HINCRBY', k(compte), avant, -1]] : []));
}

const FAIRE = {
  async moi() { /* rien à changer : on rend seulement l'état */ },

  async jouer(c, id) {
    accord(c);
    const d = dimanche(), [lot] = await redis(['HGET', k('lots'), d]);
    if (!lot) throw new Refus(409, 'Il n’y a pas de lot cette semaine. Reviens bientôt.');
    const nom = texte(c.nom, 'prénom', 60, true), joindre = contact(c.contact, true), village = texte(c.commune, 'commune', 100);
    const empreinte = court(`contact:${joindre.includes('@') ? joindre : joindre.replace(/\D/g, '').replace(/^(?:00)?33(?=\d{9}$)/, '0')}`);
    const [libre, deja] = await redis(['HSETNX', k(`contacts:${d}`), empreinte, id], ['HGET', k(`contacts:${d}`), empreinte]);
    if (!libre && deja !== id) throw new Refus(409, 'Ce téléphone ou cet email participe déjà cette semaine.');
    const [avant] = await redis(['HGET', k(`tirage:${d}`), id]);
    const expire = Math.floor(Date.parse(`${d}T12:00:00Z`) / 1000) + 60 * JOUR;
    const abonne = typeof c.endpoint === 'string' && c.endpoint ? idAbonnement(c.endpoint) : '';
    await redis(['HSET', k(`tirage:${d}`), id, JSON.stringify({ nom, contact: joindre, commune: village, abonne, empreinte, le: new Date().toISOString() })], ...['tirage', 'contacts', 'bonus', 'filleuls'].map((x) => ['EXPIREAT', k(`${x}:${d}`), expire]));
    const [fiche] = await redis(['HGET', k('joueurs'), id]);
    let code = lire(fiche)?.code;
    if (!code) {
      do code = Array.from({ length: 6 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[randomInt(31)]).join(''); while (!(await redis(['HSETNX', k('codes'), code, id]))[0]);
    }
    await redis(['HSET', k('joueurs'), id, JSON.stringify({ ...lire(fiche), code, nom: prenom(nom) })]);
    // La chaîne de graines : la personne qui invite gagne une chance, une seule fois par personne invitée et par semaine.
    if (!avant && typeof c.parrain === 'string' && CODE.test(c.parrain)) {
      const [parrain] = await redis(['HGET', k('codes'), c.parrain]);
      if (parrain && parrain !== id) {
        const [semaine, nouveau] = await redis(['HSETNX', k(`filleuls:${d}`), empreinte, parrain], ['HSETNX', k('connus'), empreinte, parrain]);
        if (semaine) await redis(['HINCRBY', k(`bonus:${d}`), parrain, 1], ...['bonus', 'filleuls'].map((x) => ['EXPIREAT', k(`${x}:${d}`), expire]));
        if (nouveau) await redis(['HINCRBY', k('chaine'), parrain, 1]);
      }
    }
    await redis(['HSETNX', k('connus'), empreinte, id]);
  },

  /** Relie les alertes de ce téléphone à la participation en cours : la personne est prévenue si elle gagne. */
  async sonner(c, id) {
    const t = k(`tirage:${dimanche()}`), [x] = await redis(['HGET', t, id]);
    if (x && typeof c.endpoint === 'string') await redis(['HSET', t, id, JSON.stringify({ ...lire(x), abonne: idAbonnement(c.endpoint) })]);
  },

  /** Efface tout ce que cette personne a donné pour les jeux en cours. */
  async partir(c, id) {
    const d = dimanche(), r = await lireReglages(), photos = k(`photos:${r.photo.manche}`);
    const [x, toutes, fiche] = await redis(['HGET', k(`tirage:${d}`), id], ['HGETALL', photos], ['HGET', k('joueurs'), id]);
    const mienne = enObjets(toutes).find(([, y]) => y.pid === id)?.[0], e = lire(x)?.empreinte, code = lire(fiche)?.code;
    await redis(['HDEL', k(`tirage:${d}`), id], ['HDEL', k('joueurs'), id], ['HDEL', k('chaine'), id], ...(e ? [['HDEL', k(`contacts:${d}`), e]] : []), ...(code ? [['HDEL', k('codes'), code]] : []),
      ...(mienne ? [['HDEL', photos, mienne], ['DEL', k(`image:${mienne}`)], ['HDEL', k(`aime:${r.photo.manche}`), mienne]] : []));
  },

  async voter(c, id) {
    const r = (await lireReglages()).village; if (!enCours(r)) throw new Refus(409, 'Le vote est fermé pour le moment.');
    await commune(c.code); await choisir(`votes:${r.manche}`, `voix:${r.manche}`, id, c.code);
  },

  async planter(c, id) {
    if (!(await lireReglages()).jardin.ouvert) throw new Refus(409, 'Ce jeu n’est pas encore ouvert.');
    await commune(c.code); await choisir('jardins', 'semis', id, c.code);
  },

  async aimer(c, id) {
    const r = (await lireReglages()).photo; if (!enCours(r)) throw new Refus(409, 'Le concours est terminé.');
    const [p] = typeof c.id === 'string' && PHOTO.test(c.id) ? await redis(['HGET', k(`photos:${r.manche}`), c.id]) : [null];
    if (lire(p)?.etat !== 'ok') throw new Refus(404, 'Cette photo n’est plus dans le concours.');
    await choisir(`coeurs:${r.manche}`, `aime:${r.manche}`, id, c.id); await redis(...effacerPhotos(r));
  },

  async photo(c, id) {
    accord(c);
    const r = (await lireReglages()).photo; if (!enCours(r)) throw new Refus(409, 'Le concours est fermé pour le moment.');
    const x = { nom: texte(c.nom, 'prénom', 60, true), contact: contact(c.contact, true), commune: texte(c.commune, 'commune', 100), pid: id, etat: 'attente', le: new Date().toISOString() };
    const image = lirePhoto(c.photo);
    if (image.extension !== 'jpg' || image.octets.length > PHOTO_MAX) throw new ErreurSaisie('La photo est trop lourde.');
    const cles = k(`photos:${r.manche}`), [toutes] = await redis(['HGETALL', cles]), l = enObjets(toutes);
    if (l.some(([, y]) => y.pid === id)) throw new Refus(409, 'Tu as déjà envoyé une photo pour ce concours.');
    if (l.length >= 400) throw new Refus(409, 'Le concours a déjà reçu toutes les photos possibles.');
    const nouveau = randomBytes(9).toString('base64url');
    await redis(['SET', k(`image:${nouveau}`), image.octets.toString('base64'), 'EX', 200 * JOUR], ['HSET', cles, nouveau, JSON.stringify(x)], ...effacerPhotos(r));
    await prevenir('equipe', { titre: 'Nouvelle photo pour le concours', texte: `${prenom(x.nom)} attend ton accord.`, lien: '/app/#/equipe/photos' }).catch(console.error);
  },
};
export async function jouer(c) {
  if (!JETON.test(c.jeton) || typeof c.action !== 'string' || !Object.hasOwn(FAIRE, c.action)) throw new Refus(400, 'Demande illisible.');
  const id = court(`joueur:${c.jeton}`);
  await FAIRE[c.action](c, id);
  const [jeux, moi] = await Promise.all([etatPublic(), etatPerso(id)]);
  return { jeux, moi };
}

/** Une photo du concours. Tant que l'équipe n'a pas dit oui, seule l'équipe la voit. */
export async function image(id, equipe) {
  if (!PHOTO.test(id)) return null;
  const r = await lireReglages(), [x, brut] = await redis(['HGET', k(`photos:${r.photo.manche}`), id], ['GET', k(`image:${id}`)]), ok = lire(x)?.etat === 'ok';
  return brut && x && (ok || equipe) ? { octets: Buffer.from(brut, 'base64'), publique: ok } : null;
}

/* ---------- Le tirage au sort ---------- */
async function tirer(semaine, refus = []) {
  const [participants, bonus, lots] = await redis(['HGETALL', k(`tirage:${semaine}`)], ['HGETALL', k(`bonus:${semaine}`)], ['HGETALL', k('lots')]);
  const plusUn = objet(bonus), lot = objet(lots)[semaine]?.titre || '', urne = enObjets(participants).filter(([id]) => !refus.includes(id));
  let g = { lot, refus, personne: true }, x = null;
  const total = urne.reduce((s, [id]) => s + 1 + Math.min(BONUS_MAX, plusUn[id] || 0), 0);
  if (total) {
    let n = randomInt(total);
    for (const [id, y] of urne) { n -= 1 + Math.min(BONUS_MAX, plusUn[id] || 0); if (n < 0) { x = y; g = { lot, refus, pid: id, nom: prenom(y.nom), commune: y.commune, participants: urne.length, le: new Date().toISOString() }; break; } }
  }
  return { g, x };
}
async function annoncerGagnant({ g, x }) {
  await prevenir('equipe', { titre: x ? `${g.nom} gagne : ${g.lot}` : `Personne n’a joué pour : ${g.lot}`, texte: x ? 'Contacte vite cette personne depuis l’espace équipe.' : 'Le lot peut servir pour une autre semaine.', lien: '/app/#/equipe/jeux' }).catch(console.error);
  if (x?.abonne) await prevenir('alertes', { titre: 'Tu as gagné !', texte: `${g.lot}. L’association te contacte très vite.`, lien: '/app/#/jouer' }, (_, id) => id === x.abonne).catch(console.error);
}
/** Appelé chaque matin : tire au sort les semaines finies qui ne l'ont pas encore été. */
export async function tiragesEnAttente() {
  const [lots, gagnants] = await redis(['HGETALL', k('lots')], ['HKEYS', k('gagnants')]), auj = aParis().slice(0, 10);
  let faits = 0;
  for (const [semaine] of enObjets(lots).filter(([s]) => s < auj && !(gagnants || []).includes(s))) {
    const t = await tirer(semaine), [premier] = await redis(['HSETNX', k('gagnants'), semaine, JSON.stringify(t.g)]);
    if (premier) { faits++; await annoncerGagnant(t); }
  }
  return faits;
}

/* ---------- Espace équipe ---------- */
export async function equipeJeux(c) {
  const d = dimanche();
  let prevenus = 0;
  if (c.action === 'jeux-lot') {
    if (typeof c.semaine !== 'string' || !SEMAINE.test(c.semaine) || c.semaine < d || new Date(`${c.semaine}T12:00:00Z`).getUTCDay() !== 0) throw new Refus(400, 'Choisis une semaine à venir.');
    if (c.lot) {
      const lot = { titre: texte(c.lot.titre, 'lot', 90, true), detail: texte(c.lot.detail, 'détails', 300), offert: texte(c.lot.offert, 'offert par', 80) };
      await redis(['HSET', k('lots'), c.semaine, JSON.stringify(lot)]);
      if (c.prevenir === true && c.semaine === d) prevenus = await prevenir('alertes', { titre: `À gagner cette semaine : ${lot.titre}`, texte: 'C’est gratuit. Tirage au sort lundi matin.', lien: '/app/#/jouer' }).catch(() => 0);
    } else {
      const [n] = await redis(['HLEN', k(`tirage:${c.semaine}`)]);
      if (n) throw new Refus(409, 'Des personnes jouent déjà pour ce lot. Tu peux le modifier, pas le retirer.');
      await redis(['HDEL', k('lots'), c.semaine]);
    }
  }
  if (c.action === 'jeux-regler') {
    if (typeof c.jeu !== 'string' || !Object.hasOwn(DEFAUT, c.jeu)) throw new Refus(400, 'Jeu inconnu.');
    const avant = (await lireReglages())[c.jeu], x = c.reglage || {}, ouvert = x.ouvert === true;
    const r = {
      village: () => ({ ouvert, enjeu: texte(x.enjeu, 'ce que gagne le village', 200, ouvert), fin: lireDate(x.fin, 'fin du vote', ouvert) }),
      photo: () => ({ ouvert, theme: texte(x.theme, 'thème', 90, ouvert), lot: texte(x.lot, 'lot', 90, ouvert), fin: lireDate(x.fin, 'fin du concours', ouvert) }),
      jardin: () => ({ ouvert, objectif: entier(x.objectif || 0, 'objectif', 1000000), recompense: texte(x.recompense, 'récompense', 200) }),
    }[c.jeu]();
    if (ouvert && r.fin && r.fin < aParis().slice(0, 10)) throw new Refus(400, 'La date de fin est déjà passée.');
    const suite = { ...avant, ...r };
    if (c.nouvelle === true && avant.manche) {
      suite.manche = String(Number(avant.manche) + 1); if (c.jeu === 'photo') suite.gagnant = '';
      const vieux = c.jeu === 'photo' ? ['photos', 'coeurs', 'aime'] : ['votes', 'voix'];
      await redis(...vieux.map((n) => ['EXPIRE', k(`${n}:${avant.manche}`), 60 * JOUR]));
    }
    await redis(['HSET', k('reglages'), c.jeu, JSON.stringify(suite)], ...(c.jeu === 'photo' && suite.fin ? effacerPhotos(suite) : []));
    const dit = { village: ['Vote pour ton village !', r.enjeu], photo: ['Nouveau concours photo', `${r.theme}. À gagner : ${r.lot}`], jardin: ['Tes graines ont poussé ?', 'Ajoute ton jardin sur la carte.'] }[c.jeu];
    if (c.prevenir === true && ouvert) prevenus = await prevenir('alertes', { titre: dit[0], texte: dit[1], lien: '/app/#/jouer' }).catch(() => 0);
  }
  if (c.action === 'jeux-photo') {
    const r = await lireReglages(), cles = k(`photos:${r.photo.manche}`), [brut] = typeof c.id === 'string' && PHOTO.test(c.id) ? await redis(['HGET', cles, c.id]) : [null], x = lire(brut);
    if (!x) throw new Refus(404, 'Cette photo n’existe plus.');
    if (c.etat === 'refus') {
      await redis(['HDEL', cles, c.id], ['DEL', k(`image:${c.id}`)], ['HDEL', k(`aime:${r.photo.manche}`), c.id]);
      if (r.photo.gagnant === c.id) await redis(['HSET', k('reglages'), 'photo', JSON.stringify({ ...r.photo, gagnant: '' })]);
    } else await redis(['HSET', cles, c.id, JSON.stringify({ ...x, etat: 'ok' })]);
    if (c.etat === 'gagnant') await redis(['HSET', k('reglages'), 'photo', JSON.stringify({ ...r.photo, gagnant: c.id })]);
  }
  if (c.action === 'jeux-retirer') {
    const [brut] = typeof c.semaine === 'string' && SEMAINE.test(c.semaine) ? await redis(['HGET', k('gagnants'), c.semaine]) : [null], g = lire(brut);
    if (!g?.pid) throw new Refus(404, 'Il n’y a pas de gagnant à remplacer.');
    const t = await tirer(c.semaine, [...(g.refus || []), g.pid]);
    if (!t.x) throw new Refus(409, 'Il n’y a plus personne d’autre dans l’urne.');
    await redis(['HSET', k('gagnants'), c.semaine, JSON.stringify(t.g)]); await annoncerGagnant(t);
  }
  if (c.action === 'jeux-cacher') {
    const [brut] = await redis(['HGET', k('joueurs'), c.joueur]), x = lire(brut);
    if (x) await redis(['HSET', k('joueurs'), c.joueur, JSON.stringify({ ...x, cache: !x.cache })]);
  }
  const [lots, gagnants, reg, chaine] = await redis(['HGETALL', k('lots')], ['HGETALL', k('gagnants')], ['HGETALL', k('reglages')], ['HGETALL', k('chaine')]);
  const r = reglagesDe(reg), tousLots = objet(lots), derniers = enObjets(gagnants).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 10);
  const semaines = Array.from({ length: 8 }, (_, i) => plus(d, i * 7));
  const semeurs = enObjets(chaine).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 20);
  const [photos, aime, voix, joueurs, ...reste] = await redis(['HGETALL', k(`photos:${r.photo.manche}`)], ['HGETALL', k(`aime:${r.photo.manche}`)], ['HGETALL', k(`voix:${r.village.manche}`)], ['HLEN', k(`tirage:${d}`)],
    ...derniers.map(([s, g]) => ['HGET', k(`tirage:${s}`), g.pid || '']), ...(semeurs.length ? [['HMGET', k('joueurs'), ...semeurs.map(([id]) => id)]] : []));
  const coeurs = objet(aime);
  return {
    actif: true, prevenus, semaine: d, joueurs, reglages: r,
    semaines: semaines.map((s) => ({ fin: s, lot: tousLots[s] || null })),
    gagnants: derniers.map(([s, g], i) => { const x = lire(reste[i]); return { semaine: s, nom: x?.nom || g.nom, contact: x?.contact || '', commune: g.commune, lot: g.lot, personne: !!g.personne, participants: g.participants || 0 }; }),
    photos: enObjets(photos).map(([id, { pid, ...x }]) => ({ id, ...x, n: coeurs[id] || 0 })).sort((a, b) => (a.etat === 'ok') - (b.etat === 'ok') || b.n - a.n),
    villages: await classement(voix, 20),
    semeurs: semeurs.map(([id, n], i) => { const x = lire(reste[derniers.length]?.[i]); return { id, n, nom: x?.nom || '', cache: !!x?.cache }; }),
  };
}
