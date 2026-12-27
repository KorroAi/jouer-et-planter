// Démarrage : contenu, navigation, boutons, mode hors connexion.
import { $, fermerFenetres, html, icone, message } from './noyau.js';
import { charger, donnees, estHorsLigne, surContenu } from './donnees.js';
import { nouveautes, preparerVus, surMoi } from './moi.js';
import { VUES } from './vues.js';
import { entretenirAlertes, lireLien, surLien } from './lien.js';
import { jouer, ACTIONS_JEUX } from './vues-jeux.js';
import { lireJeux, surJeux } from './jeux.js';
import { ACTIONS, ENVOIS, montrerAlertes, montrerInstallation } from './actions.js';

Object.assign(VUES, { jouer }); Object.assign(ACTIONS, ACTIONS_JEUX);
const zone = $('#contenu');
const MENU = [['', 'Accueil', 'maison'], ['agenda', 'Agenda', 'agenda'], ['don', 'Donner', 'coeur'], ['jouer', 'Jouer', 'cadeau'], ['aider', 'Aider', 'gens']];
const MENU_LARGE = [['', 'Accueil'], ['agenda', 'Agenda'], ['jouer', 'Jouer'], ['aider', 'Aider'], ['actus', 'Nouvelles'], ['carte', 'Carte'], ['asso', 'L’association'], ['moi', 'Mes événements']];
const PARENT = { evenement: 'agenda', actu: 'actus', equipe: 'moi', asso: '' };
const positions = new Map();
let fin = null, cle = null;
history.scrollRestoration = 'manual';

const lireAdresse = () => location.hash.replace(/^#\/?/, '').split('/').map((x) => { try { return decodeURIComponent(x); } catch { return ''; } });

function menus(nom) {
  const actif = PARENT[nom] ?? nom, enBas = actif === 'moi' ? 'agenda' : actif === 'actus' || actif === 'carte' ? '' : actif, neufs = nouveautes('evenements', donnees()), actusNeuves = nouveautes('actus', donnees());
  const point = (n, quoi) => n > 0 && html`<i class="point" aria-label="${n} ${quoi}"></i>`;
  $('#bas').innerHTML = html`${MENU.map(([id, t, i]) => html`<a href="#/${id}" class="bas__${id || 'accueil'}" ${id === enBas && html`aria-current="page"`}><span>${icone(i)}${id === 'agenda' && point(neufs, 'nouveaux')}${id === '' && point(actusNeuves, 'nouvelles')}</span>${t}</a>`)}`;
  $('#haut').innerHTML = html`<a href="#/" class="haut__logo"><img src="/app/img/logo.png" width="355" height="238" alt="Jouer et Planter, accueil"></a><nav aria-label="Menu">${MENU_LARGE.map(([id, t]) => html`<a href="#/${id}" ${id === (nom === 'asso' ? 'asso' : actif) && html`aria-current="page"`}>${t}${id === 'agenda' && point(neufs, 'nouveaux')}${id === 'actus' && point(actusNeuves, 'nouvelles')}</a>`)}</nav><a class="btn btn--orange" href="#/don" ${actif === 'don' && html`aria-current="page"`}>${icone('coeur')} Faire un don</a>`;
}

async function afficher({ garder = false, retour = false } = {}) {
  const [nom, ...reste] = lireAdresse(), nouvelleCle = [nom, ...reste].join('/');
  if (!garder && cle !== null && cle !== nouvelleCle) positions.set(cle, scrollY);
  let vue;
  if (nom === 'equipe') {
    try { vue = (await import('./equipe.js')).equipe(reste); } catch (e) { console.error(e); vue = { titre: 'Espace équipe', corps: html`<div class="page"><p>L’espace équipe a besoin d’une connexion.</p></div>` }; }
    if (lireAdresse().join('/') !== nouvelleCle) return;
  } else {
    const f = Object.hasOwn(VUES, nom) ? VUES[nom] : null;
    if (!f) { location.replace('#/'); return; }
    vue = f(...reste);
  }
  if (typeof fin === 'function') fin();
  fin = null;
  const y = garder ? scrollY : retour ? positions.get(nouvelleCle) || 0 : 0;
  document.title = nom === '' ? 'L’appli Jouer et Planter' : `${vue.titre} | Jouer et Planter`;
  document.body.className = vue.classe || '';
  zone.innerHTML = html`${estHorsLigne() && html`<p class="hors-ligne">Sans connexion. Voici la dernière version enregistrée.</p>`}
  ${(vue.retour || !vue.sansTitre) && nom !== '' && html`<div class="titre">${vue.retour && html`<a class="rond" href="${vue.retour}" aria-label="Retour">${icone('retour')}</a>`}${!vue.sansTitre && html`<h1>${vue.titre}</h1>`}</div>`}${vue.corps}`;
  scrollTo(0, y);
  if (!garder && cle !== null) zone.focus({ preventScroll: true });
  cle = nouvelleCle;
  // Une adresse déjà marquée a déjà été vue : on y revient avec le bouton retour ou avancer.
  if (!history.state?.vu) history.replaceState({ vu: true }, '');
  fin = vue.apres?.(zone) || null;
  menus(nom); // une nouveauté vient peut être d'être lue
  montrerInstallation(); montrerAlertes();
}

/* Une personne en train d'écrire ne doit pas perdre son texte : on attend avant de redessiner. */
let enAttente = false;
const occupe = () => !!document.activeElement?.closest?.('#contenu form, #contenu input') || lireAdresse()[0] === 'equipe';
function rafraichir() {
  if (cle === null) return;
  if (occupe()) { enAttente = true; menus(cle.split('/')[0]); return; }
  enAttente = false; afficher({ garder: true });
}
zone.addEventListener('focusout', () => setTimeout(() => { if (enAttente && !occupe() && !$('dialog[open]')) rafraichir(); }, 400));

addEventListener('hashchange', (e) => { fermerFenetres(); enAttente = false; afficher({ retour: e.isTrusted && !!history.state?.vu }); });
document.addEventListener('click', (e) => {
  const lien = e.target.closest('a[href^="#/"]');
  if (lien && (lien.getAttribute('href') === location.hash || (lien.getAttribute('href') === '#/' && !location.hash))) { e.preventDefault(); scrollTo({ top: 0, behavior: 'smooth' }); }
  const b = e.target.closest('[data-action]');
  if (b && ACTIONS[b.dataset.action]) { if (b.tagName === 'A') e.preventDefault(); ACTIONS[b.dataset.action](b.dataset, b); }
});
document.addEventListener('submit', (e) => { const f = e.target.closest('[data-envoi]'); if (f && ENVOIS[f.dataset.envoi]) { e.preventDefault(); ENVOIS[f.dataset.envoi](f); } });

/* Juste après une publication, la photo n'est pas encore en ligne : on la cache et on réessaie pendant deux minutes. */
zone.addEventListener('error', (e) => {
  const i = e.target, n = Number(i.dataset?.essai || 0);
  if (i.tagName !== 'IMG' || !i.src.includes('/donnees/photos/')) return;
  i.hidden = true; i.dataset.essai = n + 1;
  if (n < 24) setTimeout(() => { if (i.isConnected) { i.loading = 'eager'; i.src = i.src; } }, 5000);
}, true);
zone.addEventListener('load', (e) => { if (e.target.dataset?.essai) e.target.hidden = false; }, true);

/* ---------- Mode hors connexion et mises à jour ---------- */
let verifieLe = Date.now();
/** Une appli installée reste ouverte des jours : on cherche une nouvelle version au plus toutes les heures. */
async function chercherVersion() {
  if (Date.now() - verifieLe < 3600000) return;
  verifieLe = Date.now(); try { await (await navigator.serviceWorker?.getRegistration('/app/'))?.update(); } catch { /* plus tard */ }
}
async function installerHorsConnexion() {
  if (!('serviceWorker' in navigator)) return;
  try {
    const avait = !!navigator.serviceWorker.controller;
    const r = await navigator.serviceWorker.register('/app/sw.js', { scope: '/app/' });
    let recharge = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (avait && !recharge) { recharge = true; location.reload(); } });
    const proposer = (sw) => { if (avait) message('Une nouvelle version est prête.', { duree: 0, libelle: 'Mettre à jour', action: () => sw.postMessage('activer') }); };
    if (r.waiting) proposer(r.waiting);
    r.addEventListener('updatefound', () => { const sw = r.installing; sw?.addEventListener('statechange', () => { if (sw.state === 'installed') proposer(sw); }); });
  } catch (e) { console.warn('Mode hors connexion indisponible', e); }
}

async function demarrer() {
  try { await charger(); } catch {
    zone.innerHTML = html`<div class="page"><div class="vide"><h1>Pas de connexion</h1><p>L’appli a besoin d’internet la première fois. Réessaie dans un instant.</p><button type="button" class="btn btn--orange" id="reessayer">Réessayer</button></div></div>`;
    $('#reessayer').onclick = demarrer; return;
  }
  preparerVus(donnees());
  await Promise.race([Promise.all([lireLien(), lireJeux()]), new Promise((r) => setTimeout(r, 1200))]);
  await afficher();
  surContenu(rafraichir); surMoi(rafraichir); surLien(rafraichir); surJeux(rafraichir);
  const relire = () => { if (document.visibilityState === 'visible') { charger().catch(() => {}); lireLien(); lireJeux(); chercherVersion(); } };
  document.addEventListener('visibilitychange', relire);
  addEventListener('online', () => { charger({ force: true }).catch(() => {}); lireLien(); lireJeux(); });
  addEventListener('offline', () => charger({ force: true }).catch(() => {}));
  await installerHorsConnexion(); await entretenirAlertes(); montrerAlertes();
}
demarrer();
