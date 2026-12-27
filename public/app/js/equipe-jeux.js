// Espace équipe : les lots, les réglages des jeux, les photos à valider et les gagnants.
import { $, brut, confirmer, dateSimple, enDate, enJour, html, icone, message, nombre, pluriel } from './noyau.js';
import { champ, chargement, demander, inactif, joindre, leJour, zoneTexte } from './equipe.js';
import { lireJeux } from './jeux.js';

let jx = null;
const lire = async (corps = { action: 'jeux-etat' }) => { jx = await demander(corps); if (corps.action !== 'jeux-etat') lireJeux(); return jx; };
const lundi = (fin) => { const d = enDate(fin); d.setDate(d.getDate() - 6); return enJour(d); };
const semaine = (fin) => `Du ${dateSimple(lundi(fin)).replace(/ \d{4}$/, '')} au ${dateSimple(fin)}`;
const court = (fin) => (fin === jx.semaine ? 'Cette semaine' : semaine(fin));
const prevenus = (n) => (n > 0 ? ` ${pluriel(n, 'téléphone prévenu', 'téléphones prévenus')}.` : '');

/** Un écran qui a besoin des jeux : il montre ce qu'il connaît, puis se met à jour. */
function ecran(titre, retour, dessiner, brancher) {
  return {
    titre, retour, corps: html`<div class="page etroit" id="zone">${jx?.actif ? dessiner() : chargement}</div>`,
    apres(el) {
      let parti = false; const z = $('#zone', el), refaire = () => { if (parti) return; z.innerHTML = html`${jx.actif ? dessiner() : inactif}`; };
      const faire = async (corps) => { try { await lire(corps); } catch (e) { message(e.message); } if (jx) refaire(); };
      if (brancher) z.addEventListener('click', (e) => brancher(e, faire));
      lire().then(refaire).catch((e) => { if (!parti && !jx) z.innerHTML = html`<p>${e.message}</p>`; });
      return () => { parti = true; };
    },
  };
}
const ligne = (lien, i, titre, texte, suite = '') => html`<li><a href="#/equipe/${lien}">${icone(i)}<span><b>${titre}</b>${texte}</span>${suite}</a></li>`;
const etatJeu = (r, dit) => (r.ouvert ? (r.fin && r.fin < jx.semaine && r.fin < enJour(new Date()) ? 'Terminé' : dit) : 'Fermé');

const jeuxEquipe = () => ecran('Les jeux', '#/equipe', () => {
  const r = jx.reglages, attente = jx.photos.filter((p) => p.etat !== 'ok').length, [g] = jx.gagnants;
  const carte = (x) => (x.personne ? html`<li class="fiche-demande"><div><p class="besoin__type">Tirage de la semaine du ${dateSimple(lundi(x.semaine))}</p><h3>Personne n’a joué</h3><p>${x.lot}</p></div></li>` : html`<li class="fiche-demande"><div><p class="besoin__type">Tirage de la semaine du ${dateSimple(lundi(x.semaine))}</p><h3>${x.nom}${x.commune && `, ${x.commune}`}</h3><p>Gagne : <b>${x.lot}</b></p><p>${x.contact || 'Coordonnées déjà effacées'}</p></div><div class="boutons">${joindre(x.contact, `Tu as gagné : ${x.lot}`)}${x.contact && x.participants > 1 && html`<button type="button" class="btn btn--petit btn--clair" data-retirer="${x.semaine}" data-nom="${x.nom}">Tirer quelqu’un d’autre</button>`}</div></li>`);
  return html`${g && html`<section><h2>Le dernier tirage</h2><ul class="fiches">${carte(g)}</ul>${jx.gagnants.length > 1 && html`<details class="plus"><summary>Les tirages d’avant (${jx.gagnants.length - 1})${icone('plus')}</summary><ul class="fiches">${jx.gagnants.slice(1).map(carte)}</ul></details>`}</section>`}
  <section><h2>Le lot de la semaine</h2><p>Choisis le lot. Le tirage au sort se fait tout seul le lundi matin.</p><ul class="liens">${jx.semaines.slice(0, 5).map((s, i) => ligne(`jeux-lot/${s.fin}`, 'cadeau', court(s.fin), s.lot ? s.lot.titre : 'Pas encore de lot', i === 0 && html`<i class="pastille pastille--calme" aria-label="${pluriel(jx.joueurs, 'participation', 'participations')}">${nombre(jx.joueurs)}</i>`))}</ul></section>
  <section><h2>Les autres jeux</h2><ul class="liens">
    ${ligne('jeux-regler/village', 'maison', 'Village contre village', etatJeu(r.village, jx.villages[0] ? `${jx.villages[0].nom} en tête, ${pluriel(jx.villages[0].n, 'voix', 'voix')}` : 'Ouvert, pas encore de voix'))}
    ${ligne('jeux-regler/photo', 'photo', 'Le concours photo', etatJeu(r.photo, r.photo.theme))}
    ${ligne('photos', 'coche', 'Les photos reçues', attente ? `${attente} à valider` : pluriel(jx.photos.length, 'photo', 'photos'), attente > 0 && html`<i class="pastille">${attente}</i>`)}
    ${ligne('jeux-regler/jardin', 'pousse', 'Les jardins semés', etatJeu(r.jardin, r.jardin.objectif ? `Objectif : ${nombre(r.jardin.objectif)} jardins` : 'Ouvert'))}</ul></section>
  ${jx.semeurs.length > 0 && html`<details class="plus"><summary>Ceux qui invitent le plus${icone('plus')}</summary><p class="note">Leur prénom s’affiche dans l’appli. Cache celui qui ne convient pas.</p><ul class="palmares">${jx.semeurs.map((x) => html`<li><div><b>${x.nom || 'Sans nom'}</b><span>${pluriel(x.n, 'ami invité', 'amis invités')}</span></div><button type="button" class="btn btn--petit btn--clair" data-cacher="${x.id}">${x.cache ? 'Montrer' : 'Cacher'}</button></li>`)}</ul></details>`}
  <p class="note">Tous les jeux sont gratuits. Vendre des billets de tombola demande une autorisation du maire de la commune où est le siège : ne lie jamais un don ou un achat à une chance de gagner.</p>`;
}, async (e, faire) => {
  const t = e.target.closest('[data-retirer]'), c = e.target.closest('[data-cacher]');
  if (t && await confirmer('Tirer quelqu’un d’autre ?', `${t.dataset.nom} perdra le lot. À faire seulement si cette personne ne répond pas ou refuse.`, 'Tirer au sort')) faire({ action: 'jeux-retirer', semaine: t.dataset.retirer });
  if (c) { c.disabled = true; faire({ action: 'jeux-cacher', joueur: c.dataset.cacher }); }
});

const photos = () => ecran('Les photos reçues', '#/equipe/jeux', () => {
  const g = jx.reglages.photo.gagnant;
  return jx.photos.length ? html`<h2 class="cache">Les photos</h2><ul class="fiches">${jx.photos.map((p) => html`<li class="fiche-demande"><img class="recue" src="/api/jeux/?photo=${p.id}" alt="Photo de ${p.nom}" loading="lazy"><div><p class="besoin__type">${p.id === g ? 'Photo gagnante' : p.etat === 'ok' ? `Affichée, ${pluriel(p.n, 'voix', 'voix')}` : 'À valider'}, reçue le ${leJour(p.le)}</p><h3>${p.nom}${p.commune && `, ${p.commune}`}</h3><p>${p.contact}</p></div>
  <div class="boutons">${p.etat !== 'ok' ? html`<button type="button" class="btn btn--petit btn--vert" data-photo="${p.id}" data-etat="ok">${icone('coche')} Afficher</button>` : p.id !== g && html`<button type="button" class="btn btn--petit btn--vert" data-photo="${p.id}" data-etat="gagnant">Elle gagne</button>`}${p.id === g && joindre(p.contact, 'Ta photo a gagné')}<button type="button" class="btn btn--petit btn--clair" data-photo="${p.id}" data-etat="refus">${icone('poubelle')} Supprimer</button></div></li>`)}</ul>` : html`<div class="vide"><h2>Pas encore de photo</h2><p>Chaque photo passe par ici avant d’être affichée.</p></div>`;
}, async (e, faire) => {
  const b = e.target.closest('[data-photo]'); if (!b) return;
  const { photo: id, etat } = b.dataset;
  if (etat === 'refus' && !(await confirmer('Supprimer cette photo ?', 'Elle sera effacée pour de bon.', 'Supprimer'))) return;
  if (etat === 'gagnant' && !(await confirmer('C’est la photo gagnante ?', 'Elle s’affiche en premier, avec la mention « Photo gagnante ».', 'Oui, elle gagne'))) return;
  b.disabled = true; faire({ action: 'jeux-photo', id, etat });
});

/** Un formulaire de réglage, rempli quand l'état des jeux est connu. */
function reglage(titre, champs, corps, retirer) {
  return {
    titre, retour: '#/equipe/jeux', corps: html`<div class="page etroit" id="zone">${chargement}</div>`,
    apres(el) {
      let parti = false; const z = $('#zone', el);
      const finir = (r, dit) => { message(dit + prevenus(r.prevenus)); location.hash = '#/equipe/jeux'; };
      lire().then(() => {
        if (parti) return; if (!jx.actif) { z.innerHTML = html`${inactif}`; return; }
        z.innerHTML = html`<form class="formulaire" novalidate>${champs()}<p class="retour retour--erreur" role="alert"></p><button class="btn btn--vert btn--gros">Enregistrer</button></form>${retirer?.visible() && html`<div class="boutons"><button type="button" class="btn btn--clair" id="retirer">${icone('poubelle')} ${retirer.nom}</button></div>`}`;
        const f = $('form', z), retour = $('.retour', f), b = $('button', f), r = $('#retirer', z);
        f.addEventListener('submit', async (e) => { e.preventDefault(); retour.textContent = ''; b.disabled = true; try { finir(await lire(corps(new FormData(f))), 'C’est enregistré.'); } catch (err) { retour.textContent = err.message; b.disabled = false; } });
        if (r) r.onclick = async () => { r.disabled = true; try { finir(await lire(retirer.corps), 'C’est retiré.'); } catch (err) { message(err.message); r.disabled = false; } };
      }).catch((e) => { if (!parti) z.innerHTML = html`<p>${e.message}</p>`; });
      return () => { parti = true; };
    },
  };
}
const coche = (nom, texte, oui) => html`<label class="coche"><input type="checkbox" name="${nom}" ${oui && brut('checked')}> ${texte}</label>`;
const lotDe = (fin) => jx.semaines.find((s) => s.fin === fin)?.lot;
const lot = (fin) => reglage('Le lot de la semaine', () => { const l = lotDe(fin) || {}; return html`<p class="chapeau">${semaine(fin)}</p>${champ('titre', 'Le lot à gagner', l.titre, { maxlength: 90, placeholder: 'Un panier de légumes' })}${zoneTexte('detail', 'Quelques détails', l.detail, 3, 'Ce que c’est, comment le récupérer')}${champ('offert', 'Offert par', l.offert, { maxlength: 80, placeholder: 'le nom d’un partenaire' })}${fin === jx.semaine && coche('prevenir', 'Prévenir les téléphones abonnés', !l.titre)}`; },
  (f) => ({ action: 'jeux-lot', semaine: fin, lot: { titre: f.get('titre'), detail: f.get('detail'), offert: f.get('offert') }, prevenir: f.has('prevenir') }), { visible: () => !!lotDe(fin), nom: 'Retirer ce lot', corps: { action: 'jeux-lot', semaine: fin, lot: null } });

const REGLAGES = {
  village: ['Village contre village', (r) => html`<p class="chapeau">Chaque personne vote pour son village. Le premier au classement gagne ce que tu promets ici.</p>${coche('ouvert', 'Le jeu est ouvert', r.ouvert)}${champ('enjeu', 'Ce que gagne le village', r.enjeu, { maxlength: 200, placeholder: 'Le premier village gagne sa fête gratuite' })}${champ('fin', 'Fin du vote', r.fin, { type: 'date' })}${r.enjeu && coche('nouvelle', 'Nouveau vote : repartir de zéro')}`],
  photo: ['Le concours photo', (r) => html`<p class="chapeau">Tu valides chaque photo avant qu’elle s’affiche. À la fin, tu choisis la gagnante.</p>${coche('ouvert', 'Le concours est ouvert', r.ouvert)}${champ('theme', 'Le thème', r.theme, { maxlength: 90, placeholder: 'Ma première pousse' })}${champ('lot', 'Le lot à gagner', r.lot, { maxlength: 90 })}${champ('fin', 'Fin du concours', r.fin, { type: 'date' })}${r.theme && coche('nouvelle', 'Nouveau concours : repartir de zéro')}`],
  jardin: ['Les jardins semés', (r) => html`<p class="chapeau">Chaque personne qui sème vos graines ajoute sa commune sur la carte.</p>${coche('ouvert', 'La carte est ouverte', r.ouvert)}${champ('objectif', 'Objectif, en nombre de jardins', r.objectif || '', { type: 'number', min: 0, step: 1, inputmode: 'numeric' })}${champ('recompense', 'Ce qui se passe quand il est atteint', r.recompense, { maxlength: 200 })}`],
};
const regler = (jeu) => { const [titre, champs] = REGLAGES[jeu]; return reglage(titre, () => html`${champs(jx.reglages[jeu])}${coche('prevenir', 'Prévenir les téléphones abonnés', !jx.reglages[jeu].ouvert)}`, (f) => { const { ouvert, nouvelle, prevenir, ...x } = Object.fromEntries(f); return { action: 'jeux-regler', jeu, reglage: { ...x, ouvert: !!ouvert }, nouvelle: !!nouvelle, prevenir: !!prevenir }; }); };

export function ecranJeux(nom, id) {
  if (nom === 'jeux') return jeuxEquipe();
  if (nom === 'photos') return photos();
  if (nom === 'jeux-lot' && /^\d{4}-\d{2}-\d{2}$/.test(id || '')) return lot(id);
  if (nom === 'jeux-regler' && Object.hasOwn(REGLAGES, id || '')) return regler(id);
  return null;
}
