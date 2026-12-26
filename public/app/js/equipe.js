// Espace équipe : tout ce qui est publié ici arrive sur le site et dans l'appli.
import { $, $$, aujourdhui, brut, confirmer, copier, dateLongue, dateSimple, fenetre, heure, html, icone, lieuComplet, message, nombre, partager, passe, pluriel, simplifier } from './noyau.js';
import { donnees, installer, lireEnLigne } from './donnees.js';
import { BESOINS, TYPES, adressePartage } from './vues.js';
import { chargerLeaflet, fondDeCarte, pointCarte } from './carte.js';
import { stand } from './actions.js';
import { changer } from './moi.js';
import { abonnementActuel, abonner, etatAlertes, lireLien } from './lien.js';

const API = '/api/admin/';
let session = null, frais = null, dernier = null, boite = null;

async function demander(corps) {
  let r, j;
  try {
    r = await fetch(API, corps ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-JP-Appli': '1' }, body: JSON.stringify(corps) } : { cache: 'no-store' });
  } catch { throw new Error('Pas de connexion. Réessaie dans un instant.'); }
  try { j = await r.json(); } catch { throw new Error(r.status === 413 ? 'La photo est trop lourde.' : 'L’espace équipe ne répond pas. Il n’est peut être pas encore activé.'); }
  if (r.status === 401 && corps?.action !== 'connexion') { session = { ...session, connecte: false }; aller(''); }
  if (!r.ok) throw new Error(j.erreur || 'Ça n’a pas marché. Réessaie.');
  if (j.donnees) { frais = j.donnees; installer(j.donnees); }
  return j;
}
const aller = (p) => { const h = '#/equipe' + (p ? '/' + p : ''); if (location.hash === h) dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = h; };

/* ---------- Suivi de la mise en ligne ---------- */
async function suivre(maj) {
  for (let i = 0; i < 40 && dernier?.maj === maj; i++) {
    await new Promise((r) => setTimeout(r, i < 3 ? 2500 : 5000));
    try { const { d, copie } = await lireEnLigne(); if (!copie && d.maj >= maj) { if (dernier?.maj === maj) { dernier.enLigne = true; bandeau(); } return; } } catch { /* on réessaie */ }
  }
  if (dernier?.maj === maj) { dernier.lent = true; bandeau(); }
}
function bandeau() {
  const z = $('#suivi'); if (!z || !dernier) return;
  z.className = `suivi ${dernier.enLigne ? 'suivi--ok' : ''}`; z.hidden = false;
  z.innerHTML = html`<p>${dernier.enLigne ? icone('coche') : html`<i class="tourne"></i>`}<span><b>${dernier.texte}</b>${dernier.prevenus > 0 && `${pluriel(dernier.prevenus, 'téléphone prévenu', 'téléphones prévenus')}. `}${dernier.enLigne ? 'En ligne sur le site et dans l’appli.' : dernier.lent ? 'C’est enregistré, mais la mise en ligne prend plus de temps que d’habitude. Vérifie dans quelques minutes.' : 'Mise en ligne en cours, environ une minute.'}</span></p>
  ${dernier.element && html`<div class="boutons"><button type="button" class="btn btn--petit btn--vert" data-partage>${icone('message')} Partager sur WhatsApp</button><button type="button" class="btn btn--petit btn--clair" data-texte>${icone('copier')} Copier pour la newsletter</button>${dernier.type === 'evenement' && html`<button type="button" class="btn btn--petit btn--clair" data-code-evenement>${icone('qr')} Affiche à scanner</button>`}</div>`}`;
  const e = dernier.element; if (!e) return;
  const texte = dernier.type === 'evenement' ? `${e.titre}\n${dateLongue(e.debut)} à ${heure(e.debut)}\n${lieuComplet(e)}${e.description ? `\n\n${e.description.replace(/\*\*|## /g, '')}` : ''}` : `${e.titre}\n\n${(e.corps || e.resume).replace(/\*\*|## /g, '')}`;
  $('[data-partage]', z).onclick = () => partager({ titre: e.titre, texte: texte.slice(0, 900), url: adressePartage(e) });
  $('[data-texte]', z).onclick = () => copier(`${texte}\n\n${adressePartage(e)}`, 'Copié ! Colle le dans Brevo.');
  const q = $('[data-code-evenement]', z); if (q) q.onclick = () => stand('perso', { nom: 'Événement', titre: e.titre, texte: `${dateLongue(e.debut)} à ${heure(e.debut)}, ${e.commune}`, url: adressePartage(e) });
}
function publie(texte, maj, type, element, prevenus = 0) { dernier = { texte, maj, type, element, prevenus, enLigne: false }; suivre(maj); }

/* ---------- Petits outils de formulaire ---------- */
const champ = (nom, libelle, valeur = '', attributs = {}) => html`<label>${libelle}<input name="${nom}" value="${valeur}" ${Object.entries(attributs).map(([k, v]) => html` ${k}="${v}"`)}></label>`;
const zoneTexte = (nom, libelle, valeur = '', lignes = 5, aide = '') => html`<label>${libelle}<textarea name="${nom}" rows="${lignes}" placeholder="${aide}">${valeur}</textarea></label>`;
const choix = (nom, libelle, options, valeur) => html`<label>${libelle}<select name="${nom}">${Object.entries(options).map(([k, t]) => html`<option value="${k}" ${k === valeur && html`selected`}>${t}</option>`)}</select></label>`;
const champPhoto = (e) => html`<div class="champ-photo"><span>Photo</span><div class="champ-photo__vue">${e.photo && html`<img src="${e.photo}" alt="">`}</div><div class="boutons"><label class="btn btn--petit btn--clair">${icone('photo')} Choisir<input type="file" accept="image/*" class="cache" data-photo></label><button type="button" class="btn btn--petit btn--clair" data-photo-retirer ${!e.photo && html`hidden`}>Retirer</button></div></div>`;
const champLieu = (e, libelle, nom) => html`<div class="champ-lieu"><label>${libelle}<input name="${nom}" required maxlength="100" autocomplete="off" value="${e[nom] || ''}" placeholder="Écris puis choisis dans la liste"></label><ul class="propositions" hidden></ul><div class="mini-carte" aria-label="Position sur la carte"></div><p class="note" data-position></p></div>`;

/** Réduit la photo sur le téléphone avant l'envoi : 1600 pixels au plus. */
async function reduire(fichier) {
  const image = await createImageBitmap(fichier, { imageOrientation: 'from-image' }).catch(() => { throw new Error('Cette photo ne peut pas être lue. Essaie en JPG ou en PNG.'); });
  for (const [cote, qualite] of [[1600, 0.82], [1280, 0.72], [960, 0.6]]) {
    const k = Math.min(1, cote / Math.max(image.width, image.height)), c = document.createElement('canvas');
    c.width = Math.round(image.width * k); c.height = Math.round(image.height * k);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(image, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/jpeg', qualite);
    if (url.length < 2800000) return url;
  }
  throw new Error('La photo est trop lourde.');
}

function brancherPhoto(form, etat) {
  const vue = $('.champ-photo__vue', form); if (!vue) return;
  const retirer = $('[data-photo-retirer]', form);
  $('[data-photo]', form).addEventListener('change', async (ev) => {
    const f = ev.target.files[0]; ev.target.value = ''; if (!f) return;
    try { etat.image = await reduire(f); etat.photo = ''; vue.innerHTML = html`<img src="${etat.image}" alt="Aperçu de la photo">`; retirer.hidden = false; } catch (e) { message(e.message); }
  });
  retirer.onclick = () => { etat.image = null; etat.photo = ''; vue.textContent = ''; retirer.hidden = true; };
}

/** Les noms officiels ont des tirets, pas les textes de l'association. */
const sansTiret = (t) => t.replace(/-/g, ' ').replace(/'/g, '’');
/** Recherche de commune (service public geo.api.gouv.fr) et point déplaçable sur une petite carte. */
function brancherLieu(form, etat, nom) {
  const bloc = $('.champ-lieu', form), champNom = form.elements[nom], liste = $('.propositions', bloc), zone = $('.mini-carte', bloc), info = $('[data-position]', bloc);
  let carte = null, marqueur = null, L = null, tour = 0, minuterie;
  const dire = () => { info.textContent = etat.lat === undefined ? 'Choisis la commune dans la liste, ou touche la carte pour placer le point.' : 'Touche la carte pour déplacer le point.'; };
  const placer = (lat, lng, zoom) => {
    etat.lat = lat; etat.lng = lng; dire();
    if (!carte) return;
    if (marqueur) marqueur.setLatLng([lat, lng]); else marqueur = L.marker([lat, lng], { icon: pointCarte(L, ['#ff1fa8']) }).addTo(carte);
    if (zoom) carte.setView([lat, lng], zoom, { animate: false });
  };
  const fermer = () => { liste.hidden = true; liste.innerHTML = ''; };
  champNom.addEventListener('input', () => {
    clearTimeout(minuterie); const q = champNom.value.trim(), t = ++tour;
    // La position gardée ne correspond plus au nom : on la redemande.
    if (etat.nomPlace && simplifier(q) !== simplifier(etat.nomPlace)) { etat.lat = etat.lng = undefined; etat.nomPlace = null; marqueur?.remove(); marqueur = null; dire(); }
    if (q.length < 2) return fermer();
    minuterie = setTimeout(async () => {
      try {
        const r = await fetch(`https://geo.api.gouv.fr/communes?nom=${encodeURIComponent(q.replace(/’/g, "'"))}&fields=nom,centre,departement&boost=population&limit=6`), c = await r.json();
        if (t !== tour || !Array.isArray(c)) return;
        liste.innerHTML = html`${c.filter((x) => x.centre).map((x) => html`<li><button type="button" data-nom="${sansTiret(x.nom)}" data-lat="${x.centre.coordinates[1]}" data-lng="${x.centre.coordinates[0]}"><b>${sansTiret(x.nom)}</b> ${sansTiret(x.departement?.nom || '')}</button></li>`)}`;
        liste.hidden = !liste.children.length;
      } catch { fermer(); }
    }, 250);
  });
  liste.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; tour++; champNom.value = b.dataset.nom; etat.nomPlace = b.dataset.nom; placer(Number(b.dataset.lat), Number(b.dataset.lng), 12); fermer(); form.dispatchEvent(new Event('input')); });
  bloc.addEventListener('keydown', (e) => { if (e.key === 'Escape') fermer(); });
  bloc.addEventListener('focusout', () => setTimeout(() => { if (!bloc.contains(document.activeElement)) fermer(); }, 200));
  if (etat.lat !== undefined) etat.nomPlace = champNom.value;
  dire();
  let parti = false;
  chargerLeaflet().then((l) => {
    if (parti) return; L = l; carte = fondDeCarte(L, zone); carte.setView([44.9, 5.8], 6);
    carte.on('click', (e) => { etat.nomPlace = champNom.value; placer(e.latlng.lat, e.latlng.lng); });
    if (etat.lat !== undefined) placer(etat.lat, etat.lng, 12);
  }).catch(() => { zone.hidden = true; });
  return () => { parti = true; carte?.remove(); };
}

/* ---------- Brouillons : rien ne se perd si le téléphone s'éteint ---------- */
const cleBrouillon = (t) => `jp:brouillon:${t}`;
const lireBrouillon = (t) => { try { return JSON.parse(localStorage.getItem(cleBrouillon(t))) || null; } catch { return null; } };
const ecrireBrouillon = (t, v) => { try { if (v) localStorage.setItem(cleBrouillon(t), JSON.stringify(v)); else localStorage.removeItem(cleBrouillon(t)); } catch { /* tant pis */ } };

/* ---------- Écrans ---------- */
const NOMS = { evenement: ['Un événement', 'l’événement', 'evenements'], actu: ['Une nouvelle', 'la nouvelle', 'actus'], lieu: ['Un lieu sur la carte', 'le lieu', 'lieux'], besoin: ['Un besoin', 'le besoin', 'besoins'] };

function ecranConnexion() {
  return {
    titre: 'Espace équipe', retour: '#/moi', corps: html`<div class="page etroit" id="equipe"><p>Chargement…</p></div>`,
    apres(el) {
      let parti = false; const z = $('#equipe', el);
      const montrer = () => {
        if (parti) return;
        if (!session.configure) {
          z.innerHTML = html`<div class="vide"><h2>L’espace équipe n’est pas encore activé</h2><p>Il manque un réglage dans Vercel. La marche à suivre est dans le fichier APPLI.md du projet.</p><ul class="coches coches--manque">${(session.manques || []).map((m) => html`<li>${m}</li>`)}</ul></div>`; return;
        }
        z.innerHTML = html`<p class="chapeau">Publie une date, une nouvelle ou un lieu : le site et l’appli se mettent à jour ensemble.</p><form class="formulaire"><label>Ton prénom<input name="nom" required maxlength="40" autocomplete="username"></label><label>Mot de passe de l’équipe<input name="motDePasse" type="password" required autocomplete="current-password"></label><button class="btn btn--vert btn--gros">Entrer</button><p class="retour retour--erreur" role="alert"></p></form>`;
        $('form', z).addEventListener('submit', async (e) => {
          e.preventDefault(); const f = new FormData(e.target), b = $('button', e.target), r = $('.retour', e.target);
          b.disabled = true; r.textContent = '';
          try { session = { configure: true, ...(await demander({ action: 'connexion', nom: f.get('nom'), motDePasse: f.get('motDePasse') })) }; dispatchEvent(new HashChangeEvent('hashchange')); } catch (err) { r.textContent = err.message; b.disabled = false; }
        });
      };
      demander().then((s) => { session = s; if (parti) return; if (s.connecte) dispatchEvent(new HashChangeEvent('hashchange')); else montrer(); }).catch((e) => { if (!parti) z.innerHTML = html`<div class="vide"><h2>Espace équipe injoignable</h2><p>${e.message}</p></div>`; });
      return () => { parti = true; };
    },
  };
}

const bouton = (h, i, t, s) => html`<li><a href="#/equipe/${h}">${icone(i)}<span><b>${t}</b>${s}</span></a></li>`;
const tuile = (h, i, t, s) => html`<li><a class="tuile" href="#/equipe/${h}">${icone(i)}<b>${t}</b><span>${s}</span></a></li>`;

/* ---------- Boîte : inscriptions et demandes ---------- */
async function lireBoite(corps = { action: 'boite' }) { const a = await abonnementActuel(); boite = await demander({ endpoint: a?.endpoint, ...corps }); return boite; }
const totaux = (l = []) => ({ personnes: l.reduce((s, x) => s + x.personnes, 0), aides: l.filter((x) => x.aide).length, places: l.reduce((s, x) => s + (x.trajet === 'propose' ? x.places : 0), 0), cherchent: l.filter((x) => x.trajet === 'cherche').reduce((s, x) => s + x.personnes, 0) });
const estMail = (c) => c.includes('@');
/** 06 12 34 56 78 devient 33612345678, le format attendu par WhatsApp. */
const international = (c) => { const n = c.replace(/\D/g, ''); return c.trim().startsWith('+') ? n : n.startsWith('00') ? n.slice(2) : n.startsWith('0') ? `33${n.slice(1)}` : n; };
const joindre = (c, sujet) => c && (estMail(c)
  ? html`<a class="btn btn--petit btn--vert" href="mailto:${encodeURIComponent(c).replace('%40', '@')}?subject=${encodeURIComponent(sujet)}">${icone('email')} Répondre</a>`
  : html`<a class="btn btn--petit btn--vert" href="tel:${c.replace(/[^\d+]/g, '')}">${icone('telephone')} Appeler</a><a class="btn btn--petit btn--clair" href="https://wa.me/${international(c)}" ${brut('target="_blank" rel="noopener"')}>${icone('message')} WhatsApp</a><a class="btn btn--petit btn--clair" href="sms:${c.replace(/[^\d+]/g, '')}">SMS</a>`);
const leJour = (iso) => dateSimple(new Date(iso).toLocaleDateString('sv'));
const chargement = html`<p role="status">Chargement…</p>`;
const inactif = html`<div class="attente-date"><div><h2>Les inscriptions ne sont pas encore activées</h2><p>En branchant la mémoire de l’appli dans Vercel, tu reçois ici les « J’y vais », les bénévoles et les messages, et tu peux envoyer des alertes. C’est gratuit et la marche à suivre est dans APPLI.md.</p></div></div>`;

function tableau() {
  const d = frais || donnees(), avenir = d.evenements.filter((e) => !passe(e) && e.statut !== 'annule');
  return {
    titre: `Bonjour ${session.nom}`, retour: '#/moi', corps: html`<div class="page etroit"><div id="suivi" class="suivi" role="status" hidden></div>
  <section id="boite">${boite ? resume(avenir) : chargement}</section>
  <section><h2>Publier</h2><ul class="tuiles">${tuile('evenement/nouveau', 'agenda', 'Un événement', 'Une date dans l’agenda')}${tuile('actu/nouveau', 'photo', 'Une nouvelle', 'Texte et photo')}${tuile('besoin/nouveau', 'gens', 'Un besoin', 'Matériel, coup de main')}${tuile('passage', 'note', 'Un passage d’artistes', 'Carte et compteurs')}</ul></section>
  <section><h2>Modifier</h2><ul class="liens">${bouton('liste/evenement', 'agenda', 'Les événements', pluriel(d.evenements.length, 'événement', 'événements'))}${bouton('liste/actu', 'message', 'Les nouvelles', pluriel(d.actus.length, 'nouvelle', 'nouvelles'))}${bouton('liste/besoin', 'gens', 'Les besoins', pluriel(d.besoins.length, 'besoin', 'besoins'))}
  ${bouton('collecte', 'coeur', 'La collecte de dons', d.campagne ? d.campagne.titre : 'Fixer un objectif')}${bouton('annonce', 'cloche', 'Le bandeau de l’accueil', d.annonce ? d.annonce.texte : 'Vide pour le moment')}${bouton('chiffres', 'pousse', 'Les chiffres', d.chiffres.map((c) => c.nombre).join(', '))}${bouton('liste/lieu', 'carte', 'Les lieux de la carte', pluriel(d.lieux.length, 'lieu', 'lieux'))}</ul></section>
  <p class="boutons"><button type="button" class="btn btn--clair" id="sortir">Se déconnecter</button></p></div>`,
    apres(el) {
      let parti = false; bandeau();
      const brancher = async () => {
        const z = $('#equipe-alerte', el), b = z && $('button', z); if (!z) return;
        const possible = await etatAlertes(); if (parti) return;
        z.hidden = !['possible', 'active'].includes(possible); b.setAttribute('aria-pressed', String(boite.alerteEquipe));
        b.onclick = async () => {
          b.disabled = true;
          try { const a = await abonner(); if (!a) message('Autorise les notifications pour être prévenu.'); else { await lireBoite({ action: 'alerte-equipe', abonnement: a.toJSON(), actif: !boite.alerteEquipe }); changer((m) => { m.alertesEquipe = boite.alerteEquipe; }, { silencieux: true }); b.setAttribute('aria-pressed', String(boite.alerteEquipe)); message(boite.alerteEquipe ? 'Tu seras prévenu à chaque inscription et à chaque demande.' : 'Tu ne seras plus prévenu.'); } } catch (e) { message(e.message); }
          b.disabled = false;
        };
      };
      if (boite) brancher();
      lireLien().then(() => lireBoite()).then(() => { if (!parti) { $('#boite', el).innerHTML = html`${resume(avenir)}`; brancher(); } }).catch((e) => { if (!parti && !boite) $('#boite', el).innerHTML = html`<p>${e.message}</p>`; });
      $('#sortir', el).onclick = async () => { try { await demander({ action: 'deconnexion' }); session = null; frais = null; dernier = null; boite = null; aller(''); } catch (e) { message(e.message); } };
      return () => { parti = true; };
    },
  };
}
function resume(avenir) {
  if (!boite.actif) return inactif;
  const neuves = boite.demandes.filter((x) => !x.fait).length;
  return html`<h2>À suivre</h2><ul class="liens">
  <li><a href="#/equipe/demandes">${icone('email')}<span><b>Demandes et messages</b>${neuves ? `${neuves} à traiter` : 'Tout est traité'}</span><i class="pastille ${!neuves && 'pastille--calme'}">${neuves}</i></a></li>
  ${avenir.slice(0, 4).map((e) => { const n = totaux(boite.inscrits[e.id]); return html`<li><a href="#/equipe/inscrits/${e.id}">${icone('gens')}<span><b>${e.titre}</b>${dateSimple(e.debut)}${n.aides > 0 && `, ${pluriel(n.aides, 'coup de main', 'coups de main')}`}</span><i class="pastille pastille--calme">${nombre(n.personnes)}</i></a></li>`; })}
  <li><a href="#/equipe/alerte">${icone('cloche')}<span><b>Envoyer une alerte</b>${pluriel(boite.abonnes, 'téléphone abonné', 'téléphones abonnés')}</span></a></li>
  <li id="equipe-alerte" hidden><button type="button">${icone('telephone')}<span><b>Me prévenir ici</b>À chaque inscription et demande</span><i class="bascule" aria-hidden="true"></i></button></li></ul>`;
}

/** Un écran qui a besoin de la boîte : il l'affiche tout de suite s'il la connaît, puis la met à jour. */
function avecBoite(titre, dessiner, brancher) {
  return {
    titre, retour: '#/equipe', corps: html`<div class="page etroit" id="zone">${boite ? dessiner() : chargement}</div>`,
    apres(el) {
      let parti = false; const z = $('#zone', el), refaire = () => { if (!parti) z.innerHTML = html`${boite.actif ? dessiner() : inactif}`; };
      z.addEventListener('click', (e) => brancher(e, async (corps) => { try { await lireBoite(corps); } catch (err) { message(err.message); } if (boite) refaire(); }));
      lireBoite().then(refaire).catch((e) => { if (!parti && !boite) z.innerHTML = html`<p>${e.message}</p>`; });
      return () => { parti = true; };
    },
  };
}
const GENRES = { benevole: 'Veut être bénévole', commune: 'Veut une fête dans son village', artiste: 'Veut jouer avec nous', besoin: 'Peut aider', message: 'Message' };
const ficheDemande = (x) => html`<li class="fiche-demande ${x.fait && 'fiche-demande--fait'}"><div><p class="besoin__type">${GENRES[x.type]}, le ${leJour(x.le)}</p><h3>${x.nom}${x.commune && `, ${x.commune}`}</h3></div>
  ${[x.besoin, x.envies, x.art].filter(Boolean).map((y) => html`<p><b>${y}</b></p>`)}${x.mot && html`<p style="white-space:pre-wrap">${x.mot}</p>`}${x.lien && html`<p><a href="${x.lien}" ${brut('target="_blank" rel="noopener noreferrer"')}>${x.lien}</a></p>`}<p>${x.contact}</p>
  <div class="boutons">${joindre(x.contact, 'Jouer et Planter')}<button type="button" class="btn btn--petit btn--clair" data-fait="${x.id}" data-etat="${x.fait ? '' : 'oui'}">${x.fait ? 'Remettre à traiter' : html`${icone('coche')} Traité`}</button><button type="button" class="rond" data-jeter="${x.id}" aria-label="Supprimer la demande de ${x.nom}">${icone('poubelle')}</button></div></li>`;
const demandes = () => avecBoite('Demandes et messages', () => {
  const a = boite.demandes.filter((x) => !x.fait), f = boite.demandes.filter((x) => x.fait);
  return html`${a.length ? html`<h2 class="cache">À traiter</h2><ul class="fiches">${a.map(ficheDemande)}</ul>` : html`<div class="vide"><h2>Tout est traité</h2><p>Les bénévoles, les villages, les artistes et les messages arrivent ici.</p></div>`}
  ${f.length > 0 && html`<details class="plus"><summary>Déjà traitées (${f.length})${icone('plus')}</summary><ul class="fiches">${f.map(ficheDemande)}</ul></details>`}`;
}, async (e, faire) => {
  const f = e.target.closest('[data-fait]'), j = e.target.closest('[data-jeter]');
  if (f) { f.disabled = true; faire({ action: 'demande', id: f.dataset.fait, fait: f.dataset.etat === 'oui' }); }
  if (j && await confirmer('Supprimer cette demande ?', 'Elle sera effacée pour toute l’équipe.', 'Supprimer')) faire({ action: 'demande', id: j.dataset.jeter, effacer: true });
});

function inscrits(id) {
  const e = (frais || donnees()).evenements.find((x) => x.id === id);
  if (!e) return { titre: 'Introuvable', retour: '#/equipe', corps: html`<div class="page"><p>Cet événement n’existe plus.</p></div>` };
  const l = () => boite.inscrits[id] || [];
  const fiche = (x) => html`<li class="fiche-demande"><div><h3>${x.nom}${x.personnes > 1 && `, à ${x.personnes}`}</h3>${x.aide && html`<p>${icone('coche')} Donne un coup de main</p>`}${x.trajet === 'propose' && html`<p>Propose ${pluriel(x.places, 'place', 'places')} depuis ${x.commune}</p>`}${x.trajet === 'cherche' && html`<p>Cherche une place depuis ${x.commune}</p>`}${x.contact && html`<p>${x.contact}</p>`}</div>
    <div class="boutons">${joindre(x.contact, e.titre)}<button type="button" class="rond" data-jeter="${x.id}" aria-label="Retirer ${x.nom}">${icone('poubelle')}</button></div></li>`;
  return avecBoite(e.titre, () => {
    const n = totaux(l()), utiles = l().filter((x) => x.aide || x.trajet !== 'seul'), autres = l().filter((x) => !x.aide && x.trajet === 'seul');
    return html`<div class="bilan"><div><b>${nombre(n.personnes)}</b>${n.personnes > 1 ? 'personnes' : 'personne'}</div><div><b>${n.aides}</b>${n.aides > 1 ? 'coups de main' : 'coup de main'}</div><div><b>${n.places}</b>${n.places > 1 ? 'places proposées' : 'place proposée'}</div><div><b>${n.cherchent}</b>sans voiture</div></div>
    ${l().length ? html`<div class="boutons"><button type="button" class="btn btn--vert" data-tous>${icone('email')} Écrire aux inscrits</button><button type="button" class="btn btn--clair" data-liste>${icone('copier')} Copier la liste</button></div>
    ${utiles.length > 0 && html`<section><h2>Coups de main et trajets</h2><ul class="fiches">${utiles.map(fiche)}</ul></section>`}${autres.length > 0 && html`<section><h2>Ils viennent</h2><ul class="fiches">${autres.map(fiche)}</ul></section>`}`
    : html`<div class="vide"><h2>Personne pour le moment</h2><p>Partage l’événement pour recevoir les premières réponses.</p></div>`}<p><a href="#/equipe/evenement/${id}">Modifier l’événement</a></p>`;
  }, async (x, faire) => {
    const j = x.target.closest('[data-jeter]');
    if (j && await confirmer('Retirer cette inscription ?', 'La personne ne sera plus comptée.', 'Retirer')) faire({ action: 'desinscrire', evenement: id, id: j.dataset.jeter });
    if (x.target.closest('[data-liste]')) copier(l().map((y) => [y.nom, y.personnes > 1 && `à ${y.personnes}`, y.aide && 'coup de main', y.trajet === 'propose' && `${pluriel(y.places, 'place', 'places')} depuis ${y.commune}`, y.trajet === 'cherche' && `cherche une place depuis ${y.commune}`, y.contact].filter(Boolean).join(', ')).join('\n'), 'Liste copiée.');
    if (x.target.closest('[data-tous]')) {
      const mails = l().map((y) => y.contact).filter((c) => c && estMail(c)), tels = l().map((y) => y.contact).filter((c) => c && !estMail(c));
      fenetre('Écrire aux inscrits', html`<p>Pour une information urgente, modifie l’événement et coche « Prévenir » : toutes les personnes inscrites qui ont activé les alertes la reçoivent.</p><div class="pile">${mails.length > 0 && html`<a class="btn btn--vert" href="mailto:?bcc=${mails.map((m) => encodeURIComponent(m).replace('%40', '@')).join(',')}&subject=${encodeURIComponent(e.titre)}">${icone('email')} Email à ${pluriel(mails.length, 'personne', 'personnes')}</a>`}${tels.length > 0 && html`<button type="button" class="btn btn--clair" data-tels>${icone('copier')} Copier ${pluriel(tels.length, 'numéro', 'numéros')}</button>`}${!mails.length && !tels.length && html`<p>Personne n’a laissé de contact.</p>`}</div>`, { apres: (d) => { const b = $('[data-tels]', d); if (b) b.onclick = () => copier(tels.join(', '), 'Numéros copiés.'); } });
    }
  });
}

function liste(type) {
  const d = frais || donnees(), [, , cle] = NOMS[type];
  let l = [...d[cle]]; if (type === 'evenement') l.reverse(); if (type === 'lieu') l.sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  const sous = { evenement: (e) => `${dateSimple(e.debut)}, ${e.commune}${e.statut === 'annule' ? ', annulé' : passe(e) ? ', terminé' : ''}`, actu: (e) => dateSimple(e.date), lieu: (e) => [...new Set(e.cat)].map((c) => d.categories[c].nom).join(', '), besoin: (e) => `${BESOINS[e.type]}${e.trouve ? ', trouvé' : ''}` }[type];
  return {
    titre: { evenement: 'Les événements', actu: 'Les nouvelles', lieu: 'Les lieux', besoin: 'Les besoins' }[type], retour: '#/equipe',
    corps: html`<div class="page etroit"><div id="suivi" class="suivi" role="status" hidden></div><p class="boutons"><a class="btn btn--vert" href="#/equipe/${type}/nouveau">${icone('plus')} Ajouter</a></p>
  ${l.length ? html`<ul class="liens">${l.map((e) => html`<li><a href="#/equipe/${type}/${e.id}">${icone('crayon')}<span><b>${e.titre || e.nom}</b>${sous(e)}</span></a></li>`)}</ul>` : html`<p>Rien pour le moment.</p>`}</div>`, apres: bandeau,
  };
}

const prevenir = (libelle, coche) => boite?.actif && html`<label class="coche"><input type="checkbox" name="prevenir" ${coche && html`checked`}> ${libelle}</label>`;
const FORMULAIRES = {
  evenement: (e) => html`${champ('titre', 'Titre', e.titre, { required: '', maxlength: 120, placeholder: 'Grande fête de village' })}${choix('type', 'Type', Object.fromEntries(Object.entries(TYPES).map(([k, t]) => [k, t.nom])), e.type || 'fete')}
    ${champ('debut', 'Quand ?', e.debut, { type: 'datetime-local', required: '' })}${champLieu(e, 'Commune', 'commune')}${champ('lieu', 'Lieu exact', e.lieu, { maxlength: 160, placeholder: 'Place du village, salle des fêtes…' })}${zoneTexte('description', 'Description', e.description, 5, 'Le programme, en quelques lignes')}${champPhoto(e)}
    <details class="plus" ${(e.fin || e.apporter || e.inscription) && html`open`}><summary>Plus de détails${icone('plus')}</summary><div class="formulaire">${champ('fin', 'Fin', e.fin, { type: 'datetime-local' })}${champ('apporter', 'À apporter', e.apporter, { maxlength: 600, placeholder: 'une chaise, un instrument…' })}${champ('inscription', 'Lien de réservation', e.inscription, { type: 'url', placeholder: 'https://' })}</div></details>
    ${e.id && html`<label class="coche"><input type="checkbox" name="annule" ${e.statut === 'annule' && html`checked`}> Cet événement est annulé</label>`}${prevenir(e.id ? 'Prévenir les personnes inscrites de ce changement' : 'Prévenir les téléphones abonnés', !e.id)}`,
  actu: (e) => html`${champ('titre', 'Titre', e.titre, { required: '', maxlength: 140 })}${champ('date', 'Date', e.date || aujourdhui(), { type: 'date', required: '' })}${zoneTexte('resume', 'En une phrase ou deux', e.resume, 2)}${zoneTexte('corps', 'Texte complet', e.corps, 10, 'Une ligne vide sépare les paragraphes. ## au début d’une ligne fait un titre. **mot** met en gras.')}${champPhoto(e)}${!e.id && prevenir('Prévenir les téléphones abonnés', true)}`,
  lieu: (e, d) => html`${champLieu(e, 'Ville ou village', 'nom')}<fieldset><legend>Ce qui s’y est passé</legend><div class="cases">${Object.entries(d.categories).map(([k, c]) => html`<label><input type="checkbox" name="cat" value="${k}" ${e.cat?.includes(k) && html`checked`}><span>${c.nom}</span></label>`)}</div></fieldset>`,
  besoin: (e) => html`${champ('titre', 'Ce qu’on cherche', e.titre, { required: '', maxlength: 120, placeholder: 'Dix tables pliantes' })}${choix('type', 'Type', BESOINS, e.type || 'materiel')}${champ('commune', 'Où ?', e.commune, { maxlength: 100 })}${zoneTexte('texte', 'Précisions', e.texte, 3)}${e.id && html`<label class="coche"><input type="checkbox" name="trouve" ${e.trouve && html`checked`}> C’est trouvé !</label>`}${!e.id && prevenir('Prévenir les téléphones abonnés', false)}`,
};
function lireFormulaire(type, form, etat, ancien) {
  const f = new FormData(form), e = Object.fromEntries([...f.entries()].filter(([, v]) => typeof v === 'string'));
  delete e.prevenir;
  if (type === 'evenement') { e.statut = f.has('annule') ? 'annule' : 'confirme'; delete e.annule; }
  if (type === 'besoin') e.trouve = f.has('trouve');
  if (type === 'lieu') { const c = f.getAll('cat'); e.cat = [...(ancien?.cat || []).filter((k) => c.includes(k)), ...c.filter((k) => !ancien?.cat?.includes(k))]; }
  if (type === 'actu') e.lien = ancien?.lien || '';
  if ('photo' in etat) e.photo = etat.photo;
  if (type === 'evenement' || type === 'lieu') { e.lat = etat.lat; e.lng = etat.lng; }
  return e;
}

function edition(type, id, copieDe) {
  const d = frais || donnees(), [un, le, cle] = NOMS[type], nouveau = id === 'nouveau', ancien = nouveau ? null : d[cle].find((e) => e.id === id);
  if (!nouveau && !ancien) return { titre: 'Introuvable', retour: '#/equipe', corps: html`<div class="page"><p>Cet élément n’existe plus.</p></div>` };
  const modele = copieDe && d[cle].find((e) => e.id === copieDe), brouillon = nouveau && !modele ? lireBrouillon(type) : null;
  const e = ancien || (modele ? { ...modele, id: undefined, debut: '', fin: '', statut: 'confirme', photo: '' } : brouillon) || {};
  return {
    titre: nouveau ? un : `Modifier ${le}`, retour: nouveau ? '#/equipe' : `#/equipe/liste/${type}`,
    corps: html`<div class="page etroit">${brouillon && html`<p class="annonce">${icone('crayon')}<span>Ton brouillon a été retrouvé.</span><button type="button" class="lien" id="jeter">Repartir de zéro</button></p>`}
  <form class="formulaire" novalidate>${FORMULAIRES[type](e, d)}<p class="retour retour--erreur" role="alert"></p><button class="btn btn--vert btn--gros">${nouveau ? 'Publier' : 'Enregistrer et publier'}</button></form>
  ${!nouveau && html`<div class="boutons">${type === 'evenement' && boite?.actif && html`<a class="btn btn--clair" href="#/equipe/inscrits/${id}">${icone('gens')} Voir les inscrits</a>`}${type === 'evenement' && html`<a class="btn btn--clair" href="#/equipe/evenement/nouveau/${id}">${icone('copier')} Dupliquer</a>`}<button type="button" class="btn btn--clair" id="supprimer">${icone('poubelle')} Supprimer</button></div>`}</div>`,
    apres(el) {
      const form = $('form', el), etat = { lat: e.lat, lng: e.lng, image: null }, retour = $('.retour', form), envoyer = $('button:not([type])', form);
      if (type === 'evenement' || type === 'actu') etat.photo = e.photo || '';
      let fermerCarte;
      if (type === 'evenement') fermerCarte = brancherLieu(form, etat, 'commune');
      if (type === 'lieu') fermerCarte = brancherLieu(form, etat, 'nom');
      brancherPhoto(form, etat);
      if (type === 'evenement') form.elements.debut.addEventListener('change', () => { const deb = form.elements.debut.value, fi = form.elements.fin; fi.min = deb; });
      // Un changement de date, de lieu ou une annulation : on propose de prévenir les inscrits.
      if (type === 'evenement' && ancien && form.elements.prevenir) ['debut', 'commune', 'lieu', 'annule'].forEach((k) => form.elements[k]?.addEventListener('change', () => { form.elements.prevenir.checked = true; }));
      if (nouveau) form.addEventListener('input', () => ecrireBrouillon(type, { ...lireFormulaire(type, form, etat, null), photo: '' }));
      const jeter = $('#jeter', el); if (jeter) jeter.onclick = () => { ecrireBrouillon(type, null); dispatchEvent(new HashChangeEvent('hashchange')); };
      form.addEventListener('submit', async (ev) => {
        ev.preventDefault(); retour.textContent = '';
        const manque = $$('[required]', form).find((x) => !x.value.trim()) || $$('input', form).find((x) => !x.checkValidity());
        manque?.closest('details')?.setAttribute('open', '');
        if (manque) { retour.textContent = manque.value.trim() ? `Vérifie le champ « ${manque.closest('label').firstChild.textContent.trim()} ».` : `Il manque « ${manque.closest('label').firstChild.textContent.trim()} ».`; manque.focus(); return; }
        envoyer.disabled = true; envoyer.textContent = 'Publication…';
        try {
          const element = lireFormulaire(type, form, etat, ancien);
          const r = await demander({ action: 'enregistrer', type, id: ancien?.id, element, prevenir: new FormData(form).has('prevenir'), photo: etat.image ? etat.image.split(',')[1] : undefined });
          if (nouveau) ecrireBrouillon(type, null);
          const fini = r.donnees[cle].find((x) => x.id === r.id);
          publie(fini.titre || fini.nom, r.donnees.maj, type, type === 'evenement' || type === 'actu' ? fini : null, r.prevenus);
          aller('');
        } catch (err) { retour.textContent = err.message; envoyer.disabled = false; envoyer.textContent = 'Réessayer'; }
      });
      const s = $('#supprimer', el);
      if (s) s.onclick = async () => {
        if (!(await confirmer('Supprimer pour de bon ?', type === 'evenement' ? 'Les personnes qui l’ont noté ne le verront plus. Si l’événement n’a plus lieu, coche plutôt « annulé » pour qu’elles soient prévenues.' : `« ${e.titre || e.nom} » sera retiré du site et de l’appli.`, 'Supprimer'))) return;
        s.disabled = true;
        try { const r = await demander({ action: 'supprimer', type, id }); publie(`Supprimé : ${e.titre || e.nom}`, r.donnees.maj); aller(''); } catch (err) { message(err.message); s.disabled = false; }
      };
      return () => fermerCarte?.();
    },
  };
}

/** Écran simple : un formulaire, un envoi. */
function simple(titre, champs, envoi, brancher) {
  return {
    titre, retour: '#/equipe', corps: html`<div class="page etroit"><form class="formulaire" novalidate>${champs}<p class="retour retour--erreur" role="alert"></p><button class="btn btn--vert btn--gros">Publier</button></form></div>`,
    apres(el) {
      const form = $('form', el), retour = $('.retour', form), b = $('button:not([type])', form), etat = {}, fermer = brancher?.(form, etat);
      form.addEventListener('submit', async (e) => {
        e.preventDefault(); retour.textContent = '';
        const manque = $$('[required]', form).find((x) => !x.value.trim()); if (manque) { retour.textContent = `Il manque « ${manque.closest('label').firstChild.textContent.trim()} ».`; manque.focus(); return; }
        b.disabled = true;
        try { const [corps, dit] = envoi(new FormData(form), etat); const r = await demander(corps); publie(dit, r.donnees.maj); aller(''); } catch (err) { retour.textContent = err.message; b.disabled = false; }
      });
      return () => fermer?.();
    },
  };
}
const reglages = (r) => ({ action: 'reglages', reglages: r });
const nombre0 = { type: 'number', min: 0, step: 1, inputmode: 'numeric' };

const ECRANS = {
  passage: () => simple('Un passage d’artistes', html`<p class="chapeau">La ville s’ajoute à la carte et les compteurs avancent tout seuls.</p>${champLieu({}, 'Ville ou village', 'nom')}<div class="deux">${champ('graines', 'Sachets de graines donnés', 0, nombre0)}${champ('sorties', 'Nombre de représentations', 1, nombre0)}</div>`,
    (f, etat) => [{ action: 'passage', element: { nom: f.get('nom'), lat: etat.lat, lng: etat.lng }, graines: Number(f.get('graines') || 0), sorties: Number(f.get('sorties') || 0) }, `Passage à ${f.get('nom')}`], (form, etat) => brancherLieu(form, etat, 'nom')),
  collecte() {
    const c = (frais || donnees()).campagne || {};
    return simple('La collecte de dons', html`<p class="chapeau">Une jauge s’affiche sur le site et dans l’appli. Le montant se met à jour à la main, d’après HelloAsso. Laisse le titre vide pour retirer la collecte.</p>${champ('titre', 'Titre', c.titre, { maxlength: 120, placeholder: 'Un banquet pour tout un village' })}${zoneTexte('texte', 'À quoi servira l’argent', c.texte, 3)}<div class="deux">${champ('objectif', 'Objectif en euros', c.objectif, nombre0)}${champ('recolte', 'Déjà récolté en euros', c.recolte ?? 0, nombre0)}</div>${champ('fin', 'Date de fin (facultatif)', c.fin, { type: 'date' })}`,
      (f) => [reglages({ campagne: f.get('titre').trim() ? Object.fromEntries(f) : null }), f.get('titre').trim() ? 'La collecte' : 'La collecte est retirée']);
  },
  annonce() {
    const a = (frais || donnees()).annonce || {};
    return simple('Le bandeau de l’accueil', html`<p class="chapeau">Un bandeau en haut de l’accueil, sur le site et dans l’appli. Laisse vide pour le retirer.</p>${zoneTexte('texte', 'Ton annonce', a.texte, 2)}${champ('lien', 'Lien (facultatif)', a.lien, { placeholder: 'https:// ou /ma-commune/' })}`,
      (f) => [reglages({ annonce: f.get('texte').trim() ? Object.fromEntries(f) : null }), f.get('texte').trim() ? 'L’annonce' : 'L’annonce est retirée']);
  },
  alerte: () => ({
    ...simple('Envoyer une alerte', html`<p class="chapeau">Un message court sur tous les téléphones abonnés${boite && ` (${boite.abonnes})`}. À garder pour ce qui compte vraiment.</p>${zoneTexte('texte', 'Ton message', '', 3)}`, null), apres(el) {
      const form = $('form', el), b = $('button:not([type])', form), retour = $('.retour', form); b.textContent = 'Envoyer';
      form.addEventListener('submit', async (e) => {
        e.preventDefault(); retour.textContent = ''; const texte = form.elements.texte.value.trim();
        if (!texte) { retour.textContent = 'Écris le message à envoyer.'; return; }
        if (!(await confirmer('Envoyer maintenant ?', `« ${texte} »`, 'Envoyer'))) return;
        b.disabled = true;
        try { const r = await demander({ action: 'alerte', texte }); message(r.prevenus ? `Envoyé à ${pluriel(r.prevenus, 'téléphone', 'téléphones')}.` : 'Aucun téléphone abonné pour le moment.'); aller(''); } catch (err) { retour.textContent = err.message; b.disabled = false; }
      });
    },
  }),
  chiffres() {
    const l = (frais || donnees()).chiffres;
    return simple('Les chiffres', html`<p class="chapeau">Ils s’affichent sur l’accueil du site et de l’appli.</p>${l.map((c) => html`<fieldset><legend>${c.texte.charAt(0).toUpperCase() + c.texte.slice(1)}</legend><div class="deux">${champ(`${c.id}-prefixe`, 'Mot avant', c.prefixe, { maxlength: 20, placeholder: 'plus de' })}${champ(`${c.id}-nombre`, 'Chiffre', c.nombre, { ...nombre0, required: '' })}</div>${champ(`${c.id}-texte`, 'Texte', c.texte, { maxlength: 90, required: '' })}</fieldset>`)}`,
      (f) => [reglages({ chiffres: l.map((c) => ({ id: c.id, prefixe: f.get(`${c.id}-prefixe`), nombre: f.get(`${c.id}-nombre`), texte: f.get(`${c.id}-texte`) })) }), 'Les chiffres']);
  },
};

export function equipe([ecran, id, copieDe]) {
  if (!session?.connecte) return ecranConnexion();
  if (ecran === 'demandes') return demandes();
  if (ecran === 'inscrits' && id) return inscrits(id);
  if (Object.hasOwn(NOMS, ecran || '') && id) return edition(ecran, id, copieDe);
  if (ecran === 'liste' && Object.hasOwn(NOMS, id || '')) return liste(id);
  if (Object.hasOwn(ECRANS, ecran || '')) return ECRANS[ecran]();
  return tableau();
}
