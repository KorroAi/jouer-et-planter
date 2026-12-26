// Les dessins de l'appli : la fête de village, la carte illustrée et les petites images des boutons.
import { brut } from './noyau.js';
import { CONTOUR, LIMITES } from './france.js';

const C = { orange: '#fd9a08', vert: '#4e9b24', bleu: '#2b2f9e', rose: '#ff1fa8', ciel: '#4fc3f7', foret: '#1c3b10', creme: '#fff8e6', soleil: '#ffd84d', brique: '#d9622b', bois: '#8a5a2b' };
const PEAUX = ['#f6cfa8', '#c98a5b', '#8d5a3a', '#eab98a', '#6f4630'];
/** Un hasard toujours pareil : le même dessin à chaque ouverture. */
const hasard = (g) => () => { g = (g * 16807) % 2147483647; return (g - 1) / 2147483646; };
const petales = (x, y, t, couleurs) => { const n = couleurs.length > 1 ? 8 : 7; return `<g transform="translate(${x} ${y}) scale(${t})">${Array.from({ length: n }, (_, i) => `<ellipse cy="-15" rx="8" ry="12.5" fill="${couleurs[i % couleurs.length]}" transform="rotate(${(i * 360) / n})"/>`).join('')}<circle r="8.5" fill="#fff3d6"/></g>`; };

/** Moment de la journée : le ciel de la scène suit l'heure du téléphone. */
export const moment = (h = new Date().getHours()) => (h >= 21 || h < 6 ? 'nuit' : h >= 18 ? 'soir' : 'jour');

/* ---------- Personnages ---------- */
const tete = (x, y, peau, cheveux, longs) => `${longs ? `<path d="M${x - 14} ${y + 13}V${y - 2}a14 14 0 0 1 28 0v15z" fill="${cheveux}"/>` : ''}<circle cx="${x}" cy="${y}" r="12" fill="${PEAUX[peau]}"/><path d="M${x - 13} ${y - 1}a13 13 0 0 1 26 0q-7 -7 -13 -6 -7 0 -13 6z" fill="${cheveux}"/><circle cx="${x - 4}" cy="${y + 2}" r="1.4" fill="#1d2410"/><circle cx="${x + 5}" cy="${y + 2}" r="1.4" fill="#1d2410"/><path d="M${x - 3} ${y + 6}q3.5 3 7 0" fill="none" stroke="#1d2410" stroke-width="1.5" stroke-linecap="round"/>`;
const bras = (d, c) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>`;
/** Une personne assise derrière la table (on ne voit que le haut). */
const convive = (x, y, { peau = 0, habit, cheveux = '#3b2414', longs = false, leve = false }) => `<g>${leve ? bras(`M${x + 13} ${y - 26}L${x + 24} ${y - 52}`, habit) + `<circle cx="${x + 25}" cy="${y - 56}" r="5" fill="${PEAUX[peau]}"/>` : ''}<path d="M${x - 19} ${y}V${y - 18}q0 -18 19 -18t19 18V${y}z" fill="${habit}"/>${tete(x, y - 46, peau, cheveux, longs)}</g>`;
const jambes = (x, y, c) => `<path d="M${x - 7} ${y - 40}V${y - 3}M${x + 7} ${y - 40}V${y - 3}" stroke="${c}" stroke-width="10" stroke-linecap="round"/><path d="M${x - 14} ${y}h10M${x + 2} ${y}h10" stroke="#2a1a10" stroke-width="7" stroke-linecap="round"/>`;
const debout = (x, y, { peau = 0, habit, bas = '#2b2f9e', cheveux = '#3b2414', longs = false, avant = '', apres = '' }) => `<g>${jambes(x, y, bas)}${avant}<path d="M${x - 17} ${y - 34}V${y - 66}q0 -14 17 -14t17 14V${y - 34}z" fill="${habit}"/>${tete(x, y - 90, peau, cheveux, longs)}${apres}</g>`;
const guitariste = (x, y) => debout(x, y, { peau: 3, habit: C.rose, bas: C.foret, cheveux: '#5a2d12', apres: `<g transform="translate(${x} ${y - 46}) rotate(-24)"><rect x="8" y="-4" width="44" height="7" rx="2" fill="#5b3517"/><rect x="50" y="-6" width="10" height="11" rx="2" fill="#3b2110"/><circle cx="-10" r="16" fill="${C.orange}"/><circle cx="8" r="12.5" fill="${C.orange}"/><circle cx="1" r="5.5" fill="#5b3517"/></g>${bras(`M${x - 15} ${y - 66}L${x - 19} ${y - 46}L${x - 2} ${y - 45}`, '#d4147f')}${bras(`M${x + 15} ${y - 66}L${x + 34} ${y - 60}`, '#d4147f')}` });
const arroseuse = (x, y) => debout(x, y, { peau: 1, habit: C.soleil, bas: C.bleu, cheveux: '#22150c', longs: true, apres: `${bras(`M${x - 14} ${y - 64}L${x - 28} ${y - 48}`, '#e0b52b')}<path d="M${x - 50} ${y - 56}h22v22h-22z" fill="${C.bleu}"/><path d="M${x - 50} ${y - 42}l-15 -13" stroke="${C.bleu}" stroke-width="5"/><path d="M${x - 29} ${y - 52}q12 -2 6 12" fill="none" stroke="${C.bleu}" stroke-width="4"/><path d="M${x - 70} ${y - 50}l-3 9M${x - 64} ${y - 46}l-3 9M${x - 72} ${y - 34}l-3 8" stroke="${C.ciel}" stroke-width="3" stroke-linecap="round"/>` });

/* ---------- Décor ---------- */
const maison = (x, y, l, h, mur, nuit) => `<path d="M${x} ${y}V${y - h}h${l}V${y}z" fill="${mur}"/><path d="M${x - 7} ${y - h + 2}L${x + l / 2} ${y - h - l * 0.42}L${x + l + 7} ${y - h + 2}z" fill="${C.brique}"/><rect x="${x + l * 0.16}" y="${y - h + 9}" width="${l * 0.22}" height="13" rx="2" fill="${nuit ? C.soleil : '#7fa7c9'}"/><rect x="${x + l * 0.62}" y="${y - h + 9}" width="${l * 0.22}" height="13" rx="2" fill="${nuit ? C.soleil : '#7fa7c9'}"/><path d="M${x + l * 0.4} ${y}v-15q0 -6 ${l * 0.1} -6t${l * 0.1} 6v15z" fill="${C.bois}"/>`;
const arbre = (x, y, t, c = '#3f8a1d') => `<path d="M${x} ${y}v${-26 * t}" stroke="${C.bois}" stroke-width="${7 * t}"/><circle cx="${x}" cy="${y - 42 * t}" r="${23 * t}" fill="${c}"/><circle cx="${x - 14 * t}" cy="${y - 32 * t}" r="${15 * t}" fill="${c}"/><circle cx="${x + 15 * t}" cy="${y - 33 * t}" r="${15 * t}" fill="${c}"/>`;
const cypres = (x, y, h) => `<path d="M${x} ${y}q-13 ${-h * 0.4} 0 ${-h}q13 ${h * 0.6} 0 ${h}z" fill="#2c6414"/>`;
function guirlande(x1, y1, x2, y2, creux, nuit) {
  const n = Math.round((x2 - x1) / 30), pt = (t) => [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t + creux * 4 * t * (1 - t)];
  let s = `<path d="M${x1} ${y1}Q${(x1 + x2) / 2} ${(y1 + y2) / 2 + creux * 2} ${x2} ${y2}" fill="none" stroke="${nuit ? '#fff3d6' : C.foret}" stroke-width="2.5"/>`;
  for (let i = 0; i < n; i++) { const [x, y] = pt((i + 0.5) / n); s += nuit ? `<circle cx="${x}" cy="${y + 7}" r="13" fill="${C.soleil}" opacity=".22"/><circle cx="${x}" cy="${y + 7}" r="5.5" fill="${C.soleil}"/>` : `<path d="M${x - 10} ${y - 1}h20l-10 21z" fill="${[C.rose, '#fff', C.bleu, C.vert, C.ciel][i % 5]}"/>`; }
  return s;
}

/** La fête de village. Chaque fleur du pré est un vrai lieu de la carte. */
let numero = 0;
export function scene(couleursDesLieux = [], quand = moment(), classe = '', cadre = '0 0 1200 460') {
  const id = `ciel${++numero}`;
  const nuit = quand === 'nuit', soir = quand === 'soir', r = hasard(41);
  const ciel = nuit ? ['#1b1e63', '#3f45b5'] : soir ? ['#ff8b2e', '#ffc3a6'] : ['#fd9a08', '#ffcf6e'];
  const [h1, h2, h3] = nuit ? ['#3c5f8a', '#2f6b4a', '#245528'] : ['#a9c95a', '#78b03c', '#4e9b24'];
  const fleurs = couleursDesLieux.map((c, i) => {
    const n = couleursDesLieux.length, x = 40 + ((i * 0.618034 + 0.31) % 1) * 1120 + r() * 14, rang = i % 3, y = 428 + rang * 13 - Math.abs(x - 600) * 0.012, h = 22 + r() * 12, t = 0.5 + rang * 0.07 + r() * 0.06;
    return { y, s: `<g class="pousse" style="--n:${i % 7};transform-origin:${x.toFixed(0)}px ${y.toFixed(0)}px"><path d="M${x.toFixed(1)} ${y.toFixed(1)}v${(-h).toFixed(1)}" stroke="${C.foret}" stroke-width="3.5" stroke-linecap="round"/>${petales(x.toFixed(1), (y - h).toFixed(1), t.toFixed(2), c)}</g>`, n };
  }).sort((a, b) => a.y - b.y).map((f) => f.s).join('');
  const etoiles = nuit ? Array.from({ length: 46 }, () => `<circle cx="${(r() * 1200).toFixed(0)}" cy="${(r() * 190).toFixed(0)}" r="${(0.9 + r() * 1.4).toFixed(1)}" fill="#fff" opacity="${(0.4 + r() * 0.6).toFixed(2)}"/>`).join('') : '';
  return brut(`<svg class="scene ${classe}" viewBox="${cadre}" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs><linearGradient id="${id}" x2="0" y2="1"><stop stop-color="${ciel[0]}"/><stop offset=".72" stop-color="${ciel[1]}"/></linearGradient></defs>
  <rect y="-700" width="1200" height="701" fill="${ciel[0]}"/><rect width="1200" height="460" fill="url(#${id})"/>${etoiles}
  ${nuit ? '<circle cx="792" cy="132" r="28" fill="#fff3d6"/><circle cx="804" cy="124" r="24" fill="#2b2f82"/>' : `<circle cx="786" cy="${soir ? 184 : 146}" r="52" fill="#fff3d6" opacity=".35"/><circle cx="786" cy="${soir ? 184 : 146}" r="36" fill="#fff3d6"/>`}
  <path d="M0 262Q170 178 350 240T720 222T1010 206T1200 240V460H0z" fill="${h1}"/><path d="M0 300Q240 232 470 276T860 262T1200 290V460H0z" fill="${h2}"/>
  ${cypres(388, 276, 62)}${cypres(408, 278, 48)}${arbre(120, 288, 1.1)}${arbre(205, 276, 0.9, '#5a9e2c')}${arbre(1040, 284, 1.15)}${arbre(960, 276, 0.85, '#5a9e2c')}${arbre(842, 276, 0.8)}
  ${maison(425, 288, 48, 34, '#fbe3c0', nuit)}${maison(480, 284, 42, 46, '#fff3d6', nuit)}
  <g transform="translate(158 6)"><path d="M548 288v-92h32v92z" fill="#fff8e6"/><path d="M542 198l22 -44 22 44z" fill="${C.brique}"/><path d="M564 156v-26" stroke="${C.foret}" stroke-width="3"/><path d="M565 130l19 6 -19 7z" fill="${C.rose}"/><path d="M557 226v-12q0 -7 7 -7t7 7v12z" fill="${nuit ? C.soleil : C.bois}"/><circle cx="564" cy="243" r="7" fill="#fff" stroke="${C.foret}" stroke-width="2"/><path d="M564 243v-4M564 243h3" stroke="${C.foret}" stroke-width="1.6"/></g>
  ${maison(580, 288, 56, 36, '#fbd9a2', nuit)}${maison(648, 286, 44, 50, '#fff3d6', nuit)}${maison(530, 288, 44, 36, '#fbe3c0', nuit)}${maison(746, 290, 44, 32, '#fbe3c0', nuit)}${maison(285, 290, 46, 34, '#fff3d6', nuit)}${maison(890, 288, 48, 36, '#fff3d6', nuit)}
  <path d="M0 346Q300 300 600 310T1200 340V460H0z" fill="${h3}"/>
  <path d="M372 372V232M828 372V232" stroke="${C.bois}" stroke-width="7" stroke-linecap="round"/><g class="guirlande">${guirlande(372, 236, 828, 236, 34, nuit)}</g>

  ${convive(500, 366, { peau: 0, habit: C.bleu, cheveux: '#c9762b', longs: true })}${convive(546, 366, { peau: 2, habit: C.orange, cheveux: '#1d120a', leve: true })}${convive(592, 366, { peau: 3, habit: '#fff', cheveux: '#b9b2a6' })}${convive(638, 366, { peau: 4, habit: C.rose, cheveux: '#130b06', longs: true })}${convive(684, 366, { peau: 0, habit: C.ciel, cheveux: '#5a2d12', leve: true })}
  <path d="M466 352h254l8 40H458z" fill="#fff8e6"/><path d="M458 392h270v5q-11 9 -22.500 0t-22.500 0t-22.500 0t-22.500 0t-22.500 0t-22.500 0t-22.500 0t-22.500 0t-22.500 0t-22.500 0t-22.500 0t-22.500 0z" fill="${C.orange}"/><path d="M466 352h254" stroke="#e8dcbc" stroke-width="3"/>
  <ellipse cx="494" cy="352" rx="17" ry="5" fill="${C.bleu}"/><circle cx="488" cy="347" r="6" fill="#d8331f"/><circle cx="498" cy="346" r="6" fill="#e8542a"/><path d="M526 354l44 -9" stroke="#d99a4e" stroke-width="10" stroke-linecap="round"/><path d="M590 354v-16q0 -5 5 -5h6q5 0 5 5v16z" fill="${C.ciel}"/><path d="M590 338q9 -3 16 0" stroke="#fff" stroke-width="2"/><ellipse cx="640" cy="352" rx="22" ry="6" fill="${C.vert}"/><path d="M622 350q18 -20 36 0z" fill="#9ccf4c"/><circle cx="634" cy="343" r="3.500" fill="#d8331f"/><circle cx="646" cy="342" r="3.500" fill="#ffd84d"/><path d="M682 354v-9h14v9z" fill="${C.rose}"/>
  ${guitariste(424, 400)}<g class="notes" fill="${nuit ? '#fff3d6' : C.foret}"><path d="M452 292v-19l12 -4v19a5 4 0 1 1 -3 -3.500v-10l-6 2v15a5 4 0 1 1 -3 0z"/><path d="M394 300v-15l3 0q0 6 7 8l-1 3q-4 -1 -6 -3v8a5 4 0 1 1 -3 -1z"/></g>
  ${arroseuse(796, 402)}<g transform="translate(722 404)"><path d="M0 0v-14" stroke="${C.foret}" stroke-width="3.500" stroke-linecap="round"/><path d="M0 -10q-2 -11 -14 -11q1 11 14 11zM0 -13q1 -12 14 -13q0 13 -14 13z" fill="#9ccf4c"/></g>
  ${debout(262, 398, { peau: 2, habit: C.ciel, bas: C.foret, cheveux: '#1d120a', longs: true })}${debout(224, 400, { peau: 0, habit: C.orange, cheveux: '#c9762b' })}${debout(968, 398, { peau: 4, habit: C.rose, bas: C.foret, cheveux: '#130b06' })}
  <path d="M0 424Q300 402 600 414T1200 422V460H0z" fill="${nuit ? '#1a401d' : '#2f6b17'}"/>${fleurs}</svg>`);
}

/* ---------- Carte illustrée de l'accueil ---------- */
const mercator = (lat) => (Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI;
/** Place les noms sans qu'ils se chevauchent : rend, pour chaque point, le côté du nom ou rien. */
export function placerNoms(points, { taille = 13, rayon = 12, reserves = [] } = {}) {
  const pris = [...points.map((p) => [p.x - rayon, p.y - rayon, p.x + rayon, p.y + rayon]), ...reserves], libre = (b, i) => pris.every((o, j) => j === i || b[2] < o[0] || b[0] > o[2] || b[3] < o[1] || b[1] > o[3]);
  return points.map((p, i) => {
    const l = p.nom.length * taille * 0.56 + 6, h = taille * 0.62;
    for (const [cote, b] of [['droite', [p.x + rayon, p.y - h, p.x + rayon + l, p.y + h]], ['gauche', [p.x - rayon - l, p.y - h, p.x - rayon, p.y + h]]]) {
      if (b[0] > 2 && b[2] < p.w - 2 && libre(b, i)) { pris.push(b); return cote; }
    }
    return null;
  });
}
export function carteIllustree(lieux, categories, w = 400, h = 300) {
  if (!lieux.length) return '';
  const X = lieux.map((l) => l.lng), Y = lieux.map((l) => mercator(l.lat)), marge = 34;
  const [x0, x1, y0, y1] = [Math.min(...X), Math.max(...X), Math.min(...Y), Math.max(...Y)], e = Math.min((w - 2 * marge) / Math.max(x1 - x0, 0.6), (h - 2 * marge) / Math.max(y1 - y0, 0.6), 150);
  const px = (lng) => +(w / 2 + (lng - (x0 + x1) / 2) * e).toFixed(1), py = (m) => +(h / 2 - (m - (y0 + y1) / 2) * e).toFixed(1);
  const trace = (l) => l.map((p) => p.map(([lat, lng]) => [px(lng), py(mercator(lat))])).filter((p) => { const a = p.map((q) => q[0]), b = p.map((q) => q[1]); return Math.max(...a) > 0 && Math.min(...a) < w && Math.max(...b) > 0 && Math.min(...b) < h; }).map((p) => `M${p.map((q) => q.join(' ')).join('L')}`).join('');
  const pts = lieux.map((l, i) => ({ x: px(l.lng), y: py(Y[i]), nom: l.nom.replace(/'/g, '’'), w, c: [...new Set(l.cat)].map((k) => categories[k]?.couleur).filter(Boolean) })).sort((a, b) => a.y - b.y), noms = placerNoms(pts);
  return brut(`<svg class="illustree" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="${w}" height="${h}" fill="#f1e9d6"/><path d="${trace(CONTOUR)}z" fill="#cfe3b0"/><path d="${trace(LIMITES)}" fill="none" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/>${pts.map((p) => petales(p.x, p.y, 0.42, p.c)).join('')}<g font-family="Fredoka, sans-serif" font-size="13" font-weight="600" fill="#1c3b10" stroke="#eef5e2" stroke-width="3" paint-order="stroke" stroke-linejoin="round">${pts.map((p, i) => noms[i] && `<text x="${noms[i] === 'droite' ? p.x + 13 : p.x - 13}" y="${p.y + 4.5}" text-anchor="${noms[i] === 'droite' ? 'start' : 'end'}">${p.nom.replace(/[<&]/g, '')}</text>`).filter(Boolean).join('')}</g></svg>`);
}
/** Fond de la grande carte : la France dessinée, puis le plan détaillé quand on s'approche. */
export const poserFrance = (L, carte) => {
  const rendu = L.canvas({ padding: 0.5 }), g = L.layerGroup([L.polygon(CONTOUR, { renderer: rendu, stroke: false, fillColor: '#cfe3b0', fillOpacity: 1, interactive: false }), ...LIMITES.map((l) => L.polyline(l, { renderer: rendu, color: '#fff', weight: 1.6, interactive: false }))]);
  const voir = () => { if (carte.getZoom() < 10) g.addTo(carte); else g.remove(); };
  carte.on('zoomend', voir); voir();
};

/* ---------- Petites images des boutons ---------- */
const DESSINS = {
  don: `<path d="M22 20h36l4 44q0 6 -6 6H24q-6 0 -6 -6z" fill="#e9c48c"/><path d="M20 12h40v12H20z" rx="3" fill="#d6a968"/><path d="M20 18h40" stroke="#b98847" stroke-width="2" stroke-dasharray="4 3"/><path d="M40 60S25 51 25 41a8 8 0 0 1 15 -4a8 8 0 0 1 15 4C55 51 40 60 40 60z" fill="#ff1fa8"/>`,
  benevole: `<path d="M26 34h32v26q0 8 -8 8H34q-8 0 -8 -8z" fill="#ffd84d"/><path d="M58 40q14 -2 12 10t-14 8" fill="none" stroke="#ffd84d" stroke-width="5"/><path d="M27 54L10 36" stroke="#ffd84d" stroke-width="7"/><path d="M4 38l10 -10" stroke="#fff3d6" stroke-width="6" stroke-linecap="round"/><path d="M42 34q-2 -14 -16 -14q0 14 16 14zM42 34q0 -18 18 -22q2 20 -18 22z" fill="#9ccf4c"/>`,
  village: `<path d="M16 68V42h30v26z" fill="#fff3d6"/><path d="M10 44l21 -18 21 18z" fill="#d9622b"/><path d="M48 68V32h16v36z" fill="#fbe3c0"/><path d="M44 34l12 -20 12 20z" fill="#d9622b"/><path d="M27 68V56q0 -4 4 -4t4 4v12z" fill="#8a5a2b"/><circle cx="56" cy="44" r="4" fill="#2b2f9e"/><path d="M4 12Q30 26 76 8" fill="none" stroke="#fff" stroke-width="2"/><path d="M13 15l9 2 -7 9zM30 18l9 -1 -4 10zM62 12l9 -3 -2 10z" fill="#ffd84d"/>`,
  parler: `<path d="M14 34L52 16v44L14 46z" fill="#ff1fa8"/><path d="M52 16q9 22 0 44z" fill="#c4007a"/><path d="M20 47l5 18h10l-5 -15z" fill="#2b2f9e"/><path d="M62 30l10 -6M64 39h12M62 48l10 6" stroke="#fd9a08" stroke-width="5" stroke-linecap="round"/>`,
};
export const dessin = (n) => brut(`<svg class="dessin" viewBox="0 0 80 76" aria-hidden="true">${DESSINS[n]}</svg>`);
