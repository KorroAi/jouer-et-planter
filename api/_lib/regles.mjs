// Règles de validation du contenu. Tout ce qui est publié passe par ici, côté serveur.

export class ErreurSaisie extends Error {}

const TYPES_EVENEMENT = ['fete', 'artiste', 'plantation', 'rencontre', 'autre'];
const TYPES_BESOIN = ['materiel', 'temps', 'transport', 'autre'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MOMENT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
export const IDENTIFIANT = /^[a-z0-9][a-z0-9-]{0,79}$/;

function refuser(message) { throw new ErreurSaisie(message); }

export function texte(v, nom, max, obligatoire = false) {
  if (v === undefined || v === null) v = '';
  if (typeof v !== 'string') refuser(`Le champ « ${nom} » est invalide.`);
  // On retire les caractères de contrôle, sauf le retour à la ligne.
  v = v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').trim();
  if (obligatoire && !v) refuser(`Il manque le champ « ${nom} ».`);
  if (v.length > max) refuser(`Le champ « ${nom} » est trop long (${max} caractères au maximum).`);
  return v;
}

function choix(v, nom, liste) {
  if (!liste.includes(v)) refuser(`Le champ « ${nom} » est invalide.`);
  return v;
}

export function entier(v, nom, max) {
  const n = Number(v);
  if (v === '' || v === null || v === undefined || !Number.isInteger(n) || n < 0 || n > max) {
    refuser(`Le champ « ${nom} » doit être un nombre entier positif.`);
  }
  return n;
}

function jourValide(v) {
  const [a, m, j] = v.slice(0, 10).split('-').map(Number);
  const d = new Date(Date.UTC(a, m - 1, j));
  return a >= 2000 && a <= 2100 && d.getUTCMonth() === m - 1 && d.getUTCDate() === j;
}

export function date(v, nom, obligatoire = false) {
  v = texte(v, nom, 10, obligatoire);
  if (v && (!DATE.test(v) || !jourValide(v))) refuser(`La date « ${nom} » est invalide.`);
  return v;
}

function moment(v, nom, obligatoire = false) {
  v = texte(v, nom, 16, obligatoire);
  if (!v) return v;
  const heure = Number(v.slice(11, 13)), minute = Number(v.slice(14, 16));
  if (!MOMENT.test(v) || !jourValide(v) || heure > 23 || minute > 59) refuser(`La date « ${nom} » est invalide.`);
  return v;
}

function lien(v, nom, { interne = false } = {}) {
  v = texte(v, nom, 500);
  if (!v) return v;
  if (interne && /^\/(?!\/)[\w\-./#?=&%]*$/.test(v)) return v;
  let u;
  try { u = new URL(v); } catch { refuser(`Le lien « ${nom} » est invalide. Il doit commencer par https://`); }
  if (u.protocol !== 'https:') refuser(`Le lien « ${nom} » doit commencer par https://`);
  return u.href;
}

function position(e) {
  if (e.lat === undefined || e.lat === null || e.lat === '' || e.lng === undefined || e.lng === null || e.lng === '') return {};
  const lat = Number(e.lat), lng = Number(e.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) refuser('La position sur la carte est invalide.');
  return { lat: Math.round(lat * 1e5) / 1e5, lng: Math.round(lng * 1e5) / 1e5 };
}

function photo(v) {
  v = texte(v, 'photo', 200);
  if (v && !/^\/(donnees\/photos|images|wp-content\/uploads)\/[\w\-./]+$/.test(v)) refuser('La photo est invalide.');
  if (v.includes('..')) refuser('La photo est invalide.');
  return v;
}

export function slug(t) {
  return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');
}

const COLLECTIONS = {
  evenement: {
    cle: 'evenements', max: 500, avecPhoto: true,
    nommer: (e) => `${slug(e.titre) || 'evenement'}-${e.debut.slice(0, 10)}`,
    lire(e) {
      const r = {
        titre: texte(e.titre, 'titre', 120, true),
        type: choix(e.type, 'type', TYPES_EVENEMENT),
        debut: moment(e.debut, 'début', true),
        fin: moment(e.fin, 'fin'),
        lieu: texte(e.lieu, 'lieu', 160),
        commune: texte(e.commune, 'commune', 100, true),
        description: texte(e.description, 'description', 6000),
        apporter: texte(e.apporter, 'à apporter', 600),
        inscription: lien(e.inscription, 'inscription'),
        statut: choix(e.statut || 'confirme', 'statut', ['confirme', 'annule']),
        photo: photo(e.photo),
        ...position(e),
      };
      if (r.fin && r.fin <= r.debut) refuser('La fin doit être après le début.');
      return r;
    },
  },
  actu: {
    cle: 'actus', max: 1000, avecPhoto: true,
    nommer: (e) => slug(e.titre) || 'actu',
    lire: (e) => ({
      titre: texte(e.titre, 'titre', 140, true),
      date: date(e.date, 'date', true),
      resume: texte(e.resume, 'résumé', 400, true),
      corps: texte(e.corps, 'texte', 20000),
      photo: photo(e.photo),
      lien: lien(e.lien, 'lien', { interne: true }),
    }),
  },
  lieu: {
    cle: 'lieux', max: 2000, avecPhoto: false,
    nommer: (e) => slug(e.nom) || 'lieu',
    lire(e, donnees) {
      const cat = Array.isArray(e.cat) ? e.cat : [];
      if (!cat.length || cat.length > 8) refuser('Choisis au moins une catégorie pour ce lieu.');
      cat.forEach((k) => { if (!Object.hasOwn(donnees.categories, k)) refuser('Une catégorie est inconnue.'); });
      const p = position(e);
      if (p.lat === undefined) refuser('Place ce lieu sur la carte.');
      return { nom: texte(e.nom, 'nom', 100, true), ...p, cat: [...cat] };
    },
  },
  besoin: {
    cle: 'besoins', max: 300, avecPhoto: false,
    nommer: (e) => slug(e.titre) || 'besoin',
    lire: (e) => ({
      titre: texte(e.titre, 'titre', 120, true),
      type: choix(e.type, 'type', TYPES_BESOIN),
      texte: texte(e.texte, 'description', 1000),
      commune: texte(e.commune, 'commune', 100),
      trouve: e.trouve === true,
    }),
  },
};

export function collection(type) {
  if (typeof type !== 'string' || !Object.hasOwn(COLLECTIONS, type)) refuser('Type de contenu inconnu.');
  return COLLECTIONS[type];
}

export function lireReglages(r, donnees) {
  const sortie = {};
  if (r.annonce !== undefined) {
    const t = r.annonce ? texte(r.annonce.texte, 'annonce', 240) : '';
    sortie.annonce = t ? { texte: t, lien: lien(r.annonce.lien, 'lien de l’annonce', { interne: true }) } : null;
  }
  if (r.campagne !== undefined) {
    if (!r.campagne || !texte(r.campagne.titre, 'titre de la collecte', 120)) sortie.campagne = null;
    else {
      const c = r.campagne, objectif = entier(c.objectif, 'objectif', 10000000);
      if (!objectif) refuser('L’objectif de la collecte doit être supérieur à zéro.');
      sortie.campagne = {
        titre: texte(c.titre, 'titre de la collecte', 120, true), texte: texte(c.texte, 'texte de la collecte', 1000),
        objectif, recolte: entier(c.recolte, 'montant récolté', 10000000), fin: date(c.fin, 'fin de la collecte'),
      };
    }
  }
  if (r.chiffres !== undefined) {
    if (!Array.isArray(r.chiffres)) refuser('Les chiffres sont invalides.');
    sortie.chiffres = donnees.chiffres.map((ancien) => {
      const n = r.chiffres.find((x) => x && x.id === ancien.id);
      if (!n) return ancien;
      return { id: ancien.id, prefixe: texte(n.prefixe, 'mot avant le chiffre', 20), nombre: entier(n.nombre, 'chiffre', 100000000), texte: texte(n.texte, 'texte du chiffre', 90, true) };
    });
  }
  return sortie;
}

const POIDS_MAX = 2.6 * 1024 * 1024;

/** Vérifie une image envoyée en base64 et rend { octets, extension }. */
export function lirePhoto(base64) {
  if (typeof base64 !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) refuser('La photo est illisible.');
  const o = Buffer.from(base64, 'base64');
  if (o.length > POIDS_MAX) refuser('La photo est trop lourde.');
  if (o.length > 12 && o[0] === 0xff && o[1] === 0xd8 && o[2] === 0xff) return { octets: o, extension: 'jpg' };
  if (o.length > 12 && o.toString('latin1', 0, 4) === 'RIFF' && o.toString('latin1', 8, 12) === 'WEBP') return { octets: o, extension: 'webp' };
  if (o.length > 12 && o.readUInt32BE(0) === 0x89504e47) return { octets: o, extension: 'png' };
  return refuser('Ce format de photo n’est pas accepté.');
}

/* ---------- Ce que les visiteurs envoient à l'équipe ---------- */
export const JETON = /^[\w-]{16,64}$/;

/** Un numéro de téléphone ou une adresse email. */
export function contact(v, obligatoire) {
  v = texte(v, 'téléphone ou email', 120, obligatoire);
  if (!v) return v;
  if (/^[^\s@<>"',;?&]+@[^\s@<>"',;?&]+\.[^\s@<>"',;?&]{2,}$/.test(v)) return v.toLowerCase();
  if (/^\+?[\d .()-]{9,22}$/.test(v) && v.replace(/\D/g, '').length >= 9) return v;
  return refuser('Écris un numéro de téléphone ou une adresse email valide.');
}

export function lireInscription(i) {
  const aide = i.aide === true, trajet = choix(i.trajet || 'seul', 'trajet', ['seul', 'propose', 'cherche']);
  const personnes = entier(i.personnes ?? 1, 'nombre de personnes', 30);
  if (!personnes) refuser('Indique au moins une personne.');
  return {
    nom: texte(i.nom, 'prénom', 80, true), contact: contact(i.contact, aide || trajet !== 'seul'), personnes, aide, trajet,
    places: trajet === 'propose' ? entier(i.places ?? 1, 'places dans la voiture', 60) : 0,
    commune: trajet === 'seul' ? '' : texte(i.commune, 'commune de départ', 100, true), mot: texte(i.mot, 'mot', 500),
  };
}

const PLUS = { benevole: ['envies', 'quand'], commune: ['role'], artiste: ['art', 'lien'], besoin: ['besoin'], message: [] };
export function lireDemande(d) {
  const type = choix(d.type, 'type', Object.keys(PLUS)), plus = {};
  for (const k of PLUS[type]) plus[k] = k === 'lien' ? lien(d[k], 'lien') : texte(Array.isArray(d[k]) ? d[k].slice(0, 20).join(', ') : d[k], k, 500);
  return { type, nom: texte(d.nom, 'nom', 80, true), contact: contact(d.contact, true), commune: texte(d.commune, 'commune', 100, type === 'commune'), mot: texte(d.mot, 'message', 2000, type === 'message'), ...plus };
}
