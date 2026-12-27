// Outils communs : gabarits HTML sûrs, dates, icônes, messages, fenêtres.

class Brut { constructor(t) { this.t = t; } toString() { return this.t; } }
export const brut = (t) => new Brut(t);
const ECHAPPE = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const sur = (v) => {
  if (v === null || v === undefined || v === false || v === true) return '';
  if (v instanceof Brut) return v.t;
  if (Array.isArray(v)) return v.map(sur).join('');
  return String(v).replace(/[&<>"']/g, (c) => ECHAPPE[c]);
};
/** Gabarit : toute valeur est neutralisée, sauf si elle vient déjà de `html`. */
const insecable = (m) => m.replace(/ ([?!»])/g, '\u00a0$1').replace(/« /g, '«\u00a0');
export const html = (morceaux, ...valeurs) => new Brut(morceaux.reduce((s, m, i) => s + insecable(m) + (i < valeurs.length ? sur(valeurs[i]) : ''), ''));

export const $ = (s, d = document) => d.querySelector(s);
export const $$ = (s, d = document) => [...d.querySelectorAll(s)];
export const calme = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Dates : « 2027-06-05 » ou « 2027-06-05T11:00 », heure française ---------- */
export const enDate = (m) => { const [a, mo, j, h = 0, mi = 0] = m.split(/[-T:]/).map(Number); return new Date(a, mo - 1, j, h, mi); };
const deux = (n) => String(n).padStart(2, '0');
export const enJour = (d) => `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
export const enMoment = (d) => `${enJour(d)}T${deux(d.getHours())}:${deux(d.getMinutes())}`;
export const aujourdhui = () => enJour(new Date());
const f = (o) => new Intl.DateTimeFormat('fr-FR', o);
const F = { long: f({ weekday: 'long', day: 'numeric', month: 'long' }), annee: f({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), simple: f({ day: 'numeric', month: 'long', year: 'numeric' }), mois: f({ month: 'long', year: 'numeric' }), court: f({ month: 'short' }), jour: f({ weekday: 'short' }) };
export const majuscule = (t) => t.charAt(0).toUpperCase() + t.slice(1);
export const dateLongue = (m) => { const d = enDate(m); return majuscule((d.getFullYear() === new Date().getFullYear() ? F.long : F.annee).format(d)); };
export const dateSimple = (m) => F.simple.format(enDate(m));
export const moisAnnee = (m) => majuscule(F.mois.format(enDate(m)));
export const moisCourt = (m) => F.court.format(enDate(m)).replace('.', '');
export const jourCourt = (m) => F.jour.format(enDate(m)).replace('.', '');
export const heure = (m) => `${Number(m.slice(11, 13))}\u00a0h${m.slice(14, 16) === '00' ? '' : '\u00a0' + m.slice(14, 16)}`;
export const finDe = (e) => { if (e.fin) return e.fin; const d = enDate(e.debut); d.setHours(d.getHours() + 2); return enMoment(d); };
/** Sans heure de fin, un événement dure jusqu'au soir (même règle que le site et le serveur). */
export const passe = (e) => enDate(e.fin || `${e.debut.slice(0, 10)}T23:59`) < new Date();
export const horaire = (e) => {
  if (!e.fin) return `${dateLongue(e.debut)} à ${heure(e.debut)}`;
  if (e.fin.slice(0, 10) === e.debut.slice(0, 10)) return `${dateLongue(e.debut)}, de ${heure(e.debut)} à ${heure(e.fin)}`;
  return `Du ${dateLongue(e.debut).toLowerCase()} à ${heure(e.debut)} au ${dateLongue(e.fin).toLowerCase()} à ${heure(e.fin)}`;
};
const jours = (m) => Math.round((enDate(m.slice(0, 10)) - enDate(aujourdhui())) / 864e5);
export const dansCombien = (e) => {
  if (passe(e)) return 'Terminé';
  if (enDate(e.debut) <= new Date()) return 'En ce moment';
  const n = jours(e.debut);
  return n === 0 ? 'Aujourd’hui' : n === 1 ? 'Demain' : n < 14 ? `Dans ${n} jours` : n < 60 ? `Dans ${Math.round(n / 7)} semaines` : `Dans ${Math.round(n / 30)} mois`;
};
export const nombre = (n) => new Intl.NumberFormat('fr-FR').format(n);
export const pluriel = (n, un, plusieurs) => `${nombre(n)} ${n > 1 ? plusieurs : un}`;
export const lieuComplet = (e) => [e.lieu, e.commune].filter(Boolean).join(', ');
export const simplifier = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/* ---------- Texte écrit par l'équipe : paragraphes, ## titres, **gras**, liens ---------- */
export function enrichir(t) {
  const ligne = (x) => sur(x)
    .replace(/https:\/\/[^\s<]+[^\s<.,!?)]/g, (u) => `<a href="${u}" target="_blank" rel="noopener">${u.replace(/^https:\/\/(www\.)?/, '')}</a>`)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  return brut((t || '').split(/\n{2,}/).filter((p) => p.trim()).map((p) => p.startsWith('## ')
    ? `<h2>${ligne(p.slice(3))}</h2>` : `<p>${ligne(p.trim()).replace(/\n/g, '<br>')}</p>`).join(''));
}

/* ---------- Icônes ---------- */
const TRACES = {
  profil: '<circle cx="12" cy="8.2" r="4.2"/><path d="M4 20.500c0-4.500 3.600-6.800 8-6.800s8 2.300 8 6.800"/>',
  maison: '<path d="M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1h-4.5v-5.5h-5V21H5a1 1 0 0 1-1-1z"/>',
  agenda: '<rect x="4" y="5.5" width="16" height="15" rx="3"/><path d="M4 10.5h16M8.5 3v4M15.5 3v4"/>',
  coeur: '<path d="M12 20S4 15.2 4 9.5A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 8 2.2C20 15.2 12 20 12 20z"/>',
  carte: '<path d="M12 21s-6.5-5.6-6.5-10.8a6.5 6.5 0 0 1 13 0C18.5 15.4 12 21 12 21z"/><circle cx="12" cy="10.2" r="2.3"/>',
  pousse: '<path d="M12 21v-9M12 13C12 8.5 9 6 4.5 6 4.5 10.5 7.5 13 12 13zM12 11c0-4 2.5-6.5 7.5-6.5C19.5 9 17 11 12 11z"/>',
  cadeau: '<path d="M4.500 11h15v9.500h-15zM3 7.500h18V11H3zM12 7.500v13M12 7.500C8.800 7.500 7 6.400 7 4.900c0-2.600 4.200-2.400 5 2.600.8-5 5-5.200 5-2.600 0 1.500-1.800 2.600-5 2.600z"/>',
  retour: '<path d="M14.5 5.5 8 12l6.5 6.5"/>', fleche: '<path d="m9.5 5.5 6.5 6.5-6.5 6.5"/>',
  partage: '<path d="M12 15V4M8 7.5 12 3.5l4 4M6 11.5H5v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8h-1"/>',
  fermer: '<path d="m6 6 12 12M18 6 6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>', coche: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  note: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
  lecture: '<path d="M8 5.5v13l11-6.5z"/>', etoile: '<path d="m12 4 2.4 5.2 5.6.7-4.1 3.9 1.1 5.7-5-2.8-5 2.8 1.1-5.7L4 9.9l5.6-.7z"/>',
  goutte: '<path d="M12 4s6 6.5 6 10.5a6 6 0 0 1-12 0C6 10.5 12 4 12 4z"/>', crayon: '<path d="m5 19 1-4L16 5l3 3L9 18z"/>', poubelle: '<path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13"/>',
  qr: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.5v2.5H14zM20 14v2.5M17 20h3v-1M14 20v-.5"/>', imprimer: '<path d="M7 9V4h10v5M7 17H4v-7h16v7h-3M7 14h10v6H7z"/>', document: '<path d="M6 3.5h8l4 4v13H6zM14 3.5v4h4"/>',
  lieu: '<circle cx="12" cy="12" r="3"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4"/>', email: '<rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="m4.5 7.5 7.5 6 7.5-6"/>', message: '<path d="M4 5h16v11H11l-4.5 4v-4H4z"/>',
  copier: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V4.5H4.5V16H8"/>', gens: '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M16 5.5a3.3 3.3 0 0 1 0 6.2M18 14.5c2.3.8 3.5 2.7 3.5 5.5"/>', cadenas: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>', cloche: '<path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 1.5h-15zM10 21h4"/>', telephone: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>', photo: '<rect x="3.5" y="6.5" width="17" height="13" rx="2.5"/><circle cx="12" cy="13" r="3.5"/><path d="M8.5 6.5 10 4h4l1.5 2.5"/>',
};
export const icone = (n) => brut(`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${TRACES[n]}</svg>`);

/* ---------- Pastille : une couleur par catégorie, comme sur la carte ---------- */
export const pastille = (c) => brut(`<i class="couleur" style="background:${c.length > 1 ? `conic-gradient(${c.map((x, i) => `${x} ${(i * 360) / c.length}deg ${((i + 1) * 360) / c.length}deg`).join(',')})` : c[0]}"></i>`);

/* ---------- Messages courts ---------- */
export function message(texte, { duree = 4200, action, libelle } = {}) {
  const el = document.createElement('div');
  el.className = 'message';
  el.innerHTML = html`<span>${texte}</span>${action && html`<button type="button">${libelle}</button>`}`;
  // Une fenêtre ouverte passe au dessus de tout : le message doit être dedans pour rester visible.
  const f = $$('dialog[open]').at(-1);
  let hote = $('#messages');
  if (f) { hote = $('.messages', f) || f.appendChild(Object.assign(document.createElement('div'), { className: 'messages' })); hote.setAttribute('role', 'status'); }
  while (hote.children.length > 1) hote.firstChild.remove();
  hote.append(el);
  if (action) $('button', el).onclick = () => { el.remove(); action(); };
  if (duree) setTimeout(() => el.remove(), duree);
  return el;
}

/* ---------- Fenêtre qui monte du bas ---------- */
export function fenetre(titre, contenu, { classe = '', apres, ferme } = {}) {
  const d = document.createElement('dialog');
  d.className = `fenetre ${classe}`;
  d.setAttribute('aria-label', titre);
  d.innerHTML = html`<div class="fenetre__haut"><h2>${titre}</h2><button type="button" class="rond" data-fermer aria-label="Fermer">${icone('fermer')}</button></div><div class="fenetre__corps">${contenu}</div>`;
  document.body.append(d);
  d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-fermer]')) d.close(); });
  d.addEventListener('close', () => { d.remove(); ferme?.(); });
  d.showModal();
  apres?.(d);
  return d;
}
export const fermerFenetres = () => $$('dialog[open]').forEach((d) => d.close());

export function confirmer(titre, texte, bouton) {
  return new Promise((ok) => {
    let oui = false;
    fenetre(titre, html`<p>${texte}</p><div class="boutons"><button type="button" class="btn btn--rouge" data-oui>${bouton}</button><button type="button" class="btn btn--clair" data-fermer>Annuler</button></div>`, {
      apres: (d) => { $('[data-oui]', d).onclick = () => { oui = true; d.close(); }; }, ferme: () => ok(oui),
    });
  });
}

/* ---------- Partager, copier, écrire ---------- */
export async function copier(texte, dit = 'Copié !') {
  try { await navigator.clipboard.writeText(texte); } catch {
    const z = Object.assign(document.createElement('textarea'), { value: texte, className: 'cache' });
    ($$('dialog[open]').at(-1) || document.body).append(z); z.select();
    const ok = document.execCommand('copy'); z.remove();
    if (!ok) { message('La copie n’a pas marché. Sélectionne le texte à la main.'); return false; }
  }
  message(dit); return true;
}
export async function partager({ titre, texte, url }) {
  if (navigator.share) {
    try { await navigator.share({ title: titre, text: texte, url }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const tout = `${texte}\n${url}`;
  fenetre('Partager', html`<p class="citation">${texte}</p><div class="pile">
    <a class="btn btn--vert" href="https://wa.me/?text=${encodeURIComponent(tout)}" target="_blank" rel="noopener">${icone('message')} WhatsApp</a>
    <a class="btn btn--bleu" href="mailto:?subject=${encodeURIComponent(titre)}&body=${encodeURIComponent(tout)}">${icone('email')} Email</a>
    <button type="button" class="btn btn--clair" data-copie>${icone('copier')} Copier le message</button></div>`, {
    apres: (d) => { $('[data-copie]', d).onclick = () => copier(tout); },
  });
}

/** Réduit la photo sur le téléphone avant l'envoi. Le lieu de prise de vue caché dans le fichier disparaît aussi. */
export async function reduirePhoto(fichier, essais = [[1600, 0.82], [1280, 0.72], [960, 0.6]], poids = 2800000) {
  const image = await createImageBitmap(fichier, { imageOrientation: 'from-image' }).catch(() => { throw new Error('Cette photo ne peut pas être lue. Essaie en JPG ou en PNG.'); });
  for (const [cote, qualite] of essais) {
    const k = Math.min(1, cote / Math.max(image.width, image.height)), c = document.createElement('canvas');
    c.width = Math.round(image.width * k); c.height = Math.round(image.height * k);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(image, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/jpeg', qualite);
    if (url.length < poids) return url;
  }
  throw new Error('La photo est trop lourde.');
}


const scripts = {};
export const chargerScript = (src) => (scripts[src] ??= new Promise((ok, non) => {
  const s = document.createElement('script');
  s.src = src; s.onload = ok; s.onerror = () => { delete scripts[src]; s.remove(); non(new Error(src)); };
  document.head.append(s);
}));
