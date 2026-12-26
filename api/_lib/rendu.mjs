// Fichiers fabriqués à chaque publication : calendrier (.ics) et pages de partage (aperçu WhatsApp, Google…).

const SITE = 'https://joueretplanter.com';

export const TITRES_EVENEMENT = { fete: 'Fête de village', artiste: 'Artistes de rue', plantation: 'Plantation', rencontre: 'Rencontre', autre: 'Événement' };

const FUSEAU = ['BEGIN:VTIMEZONE', 'TZID:Europe/Paris', 'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'TZNAME:CEST',
  'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT', 'BEGIN:STANDARD', 'TZOFFSETFROM:+0200',
  'TZOFFSETTO:+0100', 'TZNAME:CET', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD', 'END:VTIMEZONE'];

const ics = (t) => t.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
const moment = (m) => m.replace(/[-:]/g, '') + '00';

/** Une ligne de calendrier ne dépasse pas 75 octets : on la replie sans couper un caractère. */
function plier(ligne) {
  const morceaux = [];
  let m = '', poids = 0;
  for (const c of ligne) {
    const p = Buffer.byteLength(c);
    if (poids + p > 74) { morceaux.push(m); m = ' '; poids = 1; }
    m += c; poids += p;
  }
  morceaux.push(m);
  return morceaux.join('\r\n');
}

/** Sans heure de fin, on compte deux heures. */
export function finDe(e) {
  if (e.fin) return e.fin;
  const [a, mo, j, h, mi] = e.debut.split(/[-T:]/).map(Number);
  return new Date(Date.UTC(a, mo - 1, j, h + 2, mi)).toISOString().slice(0, 16);
}

export const adressePartage = (id) => `${SITE}/partage/${id}/`;
export const lieuComplet = (e) => [e.lieu, e.commune].filter(Boolean).join(', ');

function fiche(e, maj) {
  const l = ['BEGIN:VEVENT', `UID:${e.id}@joueretplanter.com`, `DTSTAMP:${maj.replace(/[-:]|\.\d+/g, '')}`,
    `DTSTART;TZID=Europe/Paris:${moment(e.debut)}`, `DTEND;TZID=Europe/Paris:${moment(finDe(e))}`,
    `SUMMARY:${ics((e.statut === 'annule' ? 'Annulé : ' : '') + e.titre)}`, `LOCATION:${ics(lieuComplet(e))}`,
    `DESCRIPTION:${ics([e.description, e.apporter && `À apporter : ${e.apporter}`, adressePartage(e.id)].filter(Boolean).join('\n\n'))}`,
    `URL:${adressePartage(e.id)}`, `STATUS:${e.statut === 'annule' ? 'CANCELLED' : 'CONFIRMED'}`];
  if (e.lat !== undefined) l.push(`GEO:${e.lat};${e.lng}`);
  if (e.statut !== 'annule') {
    for (const avant of ['-P1D', '-PT2H']) l.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${ics(e.titre)}`, `TRIGGER:${avant}`, 'END:VALARM');
  }
  return [...l, 'END:VEVENT'];
}

export function calendrier(evenements, maj) {
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Jouer et Planter//Appli//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:Jouer et Planter', 'X-WR-TIMEZONE:Europe/Paris', 'REFRESH-INTERVAL;VALUE=DURATION:PT12H', 'X-PUBLISHED-TTL:PT12H',
    ...FUSEAU, ...evenements.flatMap((e) => fiche(e, maj)), 'END:VCALENDAR'].map(plier).join('\r\n') + '\r\n';
}

const h = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const json = (o) => JSON.stringify(o).replace(/</g, '\\u003c');

export function dateLongue(m) {
  const [a, mo, j] = m.slice(0, 10).split('-').map(Number);
  return new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(a, mo - 1, j)));
}
const heure = (m) => `${Number(m.slice(11, 13))} h${m.slice(14, 16) === '00' ? '' : ' ' + m.slice(14, 16)}`;

/** Petite page avec l'aperçu pour les réseaux et Google. Elle ouvre ensuite l'appli au bon endroit. */
export function pagePartage(type, e) {
  const evenement = type === 'evenement';
  const cible = `/app/#/${evenement ? 'evenement' : 'actu'}/${e.id}`;
  const quand = evenement ? `${dateLongue(e.debut)} à ${heure(e.debut)}` : dateLongue(e.date);
  const resume = evenement
    ? `${e.statut === 'annule' ? 'Annulé. ' : ''}${quand[0].toUpperCase()}${quand.slice(1)}, ${lieuComplet(e)}. ${e.description.replace(/[*#]+/g, '').replace(/\s+/g, ' ').slice(0, 160)}`.trim()
    : e.resume;
  const image = SITE + (e.photo || '/app/img/partage.png');
  const donnees = evenement ? {
    '@context': 'https://schema.org', '@type': 'Event', name: e.titre, startDate: e.debut, endDate: finDe(e), description: resume, image: [image],
    eventStatus: `https://schema.org/${e.statut === 'annule' ? 'EventCancelled' : 'EventScheduled'}`, eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    location: { '@type': 'Place', name: e.lieu || e.commune, address: { '@type': 'PostalAddress', addressLocality: e.commune, addressCountry: 'FR' } },
    organizer: { '@type': 'Organization', name: 'Association Jouer et Planter', url: SITE + '/' },
  } : {
    '@context': 'https://schema.org', '@type': 'NewsArticle', headline: e.titre, datePublished: e.date, description: resume, image: [image],
    author: { '@type': 'Organization', name: 'Association Jouer et Planter', url: SITE + '/' },
  };
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${h(e.titre)} | Jouer et Planter</title>
<meta name="description" content="${h(resume)}">
<link rel="canonical" href="${adressePartage(e.id)}">
<meta property="og:type" content="${evenement ? 'website' : 'article'}">
<meta property="og:site_name" content="Jouer et Planter">
<meta property="og:locale" content="fr_FR">
<meta property="og:title" content="${h(e.titre)}">
<meta property="og:description" content="${h(resume)}">
<meta property="og:url" content="${adressePartage(e.id)}">
<meta property="og:image" content="${h(image)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/app/img/icone.svg" type="image/svg+xml">
<script type="application/ld+json">${json(donnees)}</script>
<script>location.replace(${json(cible)})</script>
<style>body{margin:0;min-height:100vh;display:grid;place-content:center;gap:12px;padding:24px;background:#fff6e2;color:#1d2410;font:18px/1.5 system-ui,sans-serif;max-width:34em;margin:auto}h1{color:#1c3b10;line-height:1.1;margin:0}a{color:#2f6b17;font-weight:700}</style>
</head>
<body>
<h1>${h(e.titre)}</h1>
<p>${h(resume)}</p>
<p><a href="${h(cible)}">Ouvrir dans l’appli Jouer et Planter</a></p>
</body>
</html>
`;
}
