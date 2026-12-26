// Les écrans de l'appli. Chaque vue rend { titre, corps, classe?, retour?, apres? }.
import { $, aujourdhui, brut, dansCombien, dateSimple, enDate, enrichir, fleur, heure, horaire, html, icone, jourCourt, lieuComplet, moisAnnee, moisCourt, nombre, passe, pluriel } from './noyau.js';
import { actu, charger, donnees, evenement, lieux } from './donnees.js';
import { estNouveau, marquerVu, mesEvenements, moi, reponse, vuChangement } from './moi.js';
import { combien, direct } from './lien.js';
import { carteIllustree, dessin, moment, scene } from './decor.js';
import { AGENDA_ICS, EMAIL, HELLOASSO, SITE, WHATSAPP } from './config.js';

export const TYPES = {
  fete: { nom: 'Fête de village', couleur: '#ff1fa8' }, artiste: { nom: 'Artistes de rue', couleur: '#fd9a08' },
  plantation: { nom: 'Plantation', couleur: '#4e9b24' }, rencontre: { nom: 'Rencontre', couleur: '#2b2f9e' }, autre: { nom: 'Événement', couleur: '#4fc3f7' },
};
export const BESOINS = { materiel: 'Matériel', temps: 'Coup de main', transport: 'Transport', autre: 'Autre' };
const externe = brut('target="_blank" rel="noopener"');

/* ---------- Morceaux réutilisés ---------- */
const typeDe = (e) => TYPES[e.type] || TYPES.autre;
const date = (e) => html`<span class="jour" style="--type:${typeDe(e).couleur}"><small>${jourCourt(e.debut)}</small><b>${enDate(e.debut).getDate()}</b><small>${moisCourt(e.debut)}</small></span>`;
const viennent = (id) => { const n = combien(id); return n > 1 ? html`<span class="viennent">${icone('gens')} ${nombre(n)} personnes viennent</span>` : ''; };
const etat = (e) => (e.statut === 'annule' ? html`<i class="etat etat--annule">Annulé</i>` : reponse(e.id) ? html`<i class="etat">${passe(e) ? 'J’y étais' : 'J’y vais'}</i>` : estNouveau('evenements', e.id) ? html`<i class="etat etat--neuf">Nouveau</i>` : '');

/** Une ligne d'agenda : la date, le titre, l'heure et le lieu. */
export const ligneEvenement = (e) => html`<li><a class="evt ${passe(e) && 'evt--passe'} ${e.statut === 'annule' && 'evt--annule'}" href="#/evenement/${e.id}">${date(e)}
  <span class="evt__texte"><strong>${e.titre}</strong><span>${heure(e.debut)}, ${e.commune}</span>${e.change ? html`<span class="alerte">La date ou le lieu a changé</span>` : !passe(e) && html`<span class="evt__quand">${dansCombien(e)}</span>`}</span>${etat(e)}</a></li>`;
const agendaListe = (l) => html`<ul class="evts">${l.map(ligneEvenement)}</ul>`;

/** Le prochain rendez vous, en grand, avec le bouton pour dire qu'on vient. */
const vedette = (e) => html`<article class="vedette" style="--type:${typeDe(e).couleur}">
  <a class="vedette__lien" href="#/evenement/${e.id}">${e.photo ? html`<img src="${e.photo}" alt="">` : html`<span class="vedette__fleurs" aria-hidden="true">${['#fff', '#fff3d6', '#fff'].map((c) => fleur([c], { tige: 40 }))}</span>`}
  <span class="vedette__quand">${dansCombien(e)}</span></a>
  <div class="vedette__corps">${date(e)}<div><h3><a href="#/evenement/${e.id}">${e.titre}</a></h3><p>${horaire(e)}</p><p>${lieuComplet(e)}</p>${viennent(e.id)}</div></div>
  <div class="vedette__boutons">${boutonVenir(e)}<a class="btn btn--clair" href="#/evenement/${e.id}">Détails</a></div></article>`;
const boutonVenir = (e) => (reponse(e.id)
  ? html`<button type="button" class="btn btn--venu" data-action="venir" data-id="${e.id}">${icone('coche')} J’y vais${reponse(e.id).personnes > 1 && `, à ${reponse(e.id).personnes}`}</button>`
  : html`<button type="button" class="btn btn--vert" data-action="venir" data-id="${e.id}">J’y vais</button>`);

const carteActu = (a, grande = false) => html`<a class="actu ${grande === true && 'actu--grande'}" href="#/actu/${a.id}">
  ${grande === true && !a.photo ? html`<span class="actu__scene">${decor('jour', '', '372 262 330 170')}</span>` : a.photo ? html`<img src="${a.photo}" alt="" loading="lazy" decoding="async">` : html`<span class="actu__fleur">${fleur(['#fd9a08', '#2b2f9e'])}</span>`}
  <span class="actu__texte"><strong>${a.titre}</strong><span>${a.resume}</span><small>${dateSimple(a.date)}${estNouveau('actus', a.id) && html` <i class="etat etat--neuf">Nouveau</i>`}</small></span></a>`;

export const jauge = (c) => {
  const p = Math.min(100, Math.round((c.recolte / c.objectif) * 100));
  return html`<div class="jauge" role="img" aria-label="${nombre(c.recolte)} euros récoltés sur ${nombre(c.objectif)}, soit ${p} pour cent">
  <div class="jauge__piste"><div class="jauge__tige" style="width:${Math.max(3, p)}%"></div></div>
  <div class="jauge__nombres"><b>${nombre(c.recolte)} €</b><span>sur ${nombre(c.objectif)} €</span></div></div>`;
};
export const collecteEnCours = (d) => (d.campagne && (!d.campagne.fin || d.campagne.fin >= aujourdhui()) ? d.campagne : null);

const vide = (titre, texte, suite = '') => html`<div class="vide">${fleur(['#fd9a08'], { tige: 46 })}<h2>${titre}</h2><p>${texte}</p>${suite}</div>`;
/** Une alerte peut arriver une minute avant la mise en ligne : on regarde de nouveau toutes les cinq secondes. */
const introuvable = (quoi) => ({
  titre: quoi, retour: '#/', corps: vide(quoi, 'S’il vient d’être publié, il s’affiche ici dans une minute. Sinon, l’association l’a retiré.', html`<a class="btn btn--orange" href="#/">Revenir à l’accueil</a>`),
  apres: () => { let n = 0; const t = setInterval(() => { if (++n > 24) clearInterval(t); else if (document.visibilityState === 'visible') charger({ force: true }).catch(() => {}); }, 5000); return () => clearInterval(t); },
});
const tri = (d) => ({ avenir: d.evenements.filter((e) => !passe(e)), passes: d.evenements.filter(passe).reverse() });
const besoin = (b) => html`<li class="besoin"><div><p class="besoin__type">${BESOINS[b.type]}${b.commune && `, ${b.commune}`}</p><h3>${b.titre}</h3>${b.texte && html`<p>${b.texte}</p>`}</div><button type="button" class="btn btn--petit btn--vert" data-action="repondre-besoin" data-id="${b.id}">Je peux aider</button></li>`;
const sansDate = (titre) => html`<div class="attente-date">${fleur(['#ff1fa8'], { tige: 40 })}<div><h2>${titre}</h2><p>La prochaine fête se prépare : banquet gratuit, spectacle vivant et graines données.</p></div><button type="button" class="btn btn--vert" data-action="prevenir">${icone('cloche')} Me prévenir de la date</button></div>`;

/** La fête dessinée, avec une fleur par lieu de la carte. */
const decor = (quand, classe, cadre) => { const d = donnees(); return scene(lieux().map((l) => [...new Set(l.cat)].map((k) => d.categories[k]?.couleur).filter(Boolean)), quand, classe, cadre); };
const onglets = (ici) => html`<nav class="onglets" aria-label="Agenda"><a href="#/agenda" ${ici === 'agenda' && brut('aria-current="page"')}>Toutes les dates</a><a href="#/moi" ${ici === 'moi' && brut('aria-current="page"')}>Mes événements</a></nav>`;
let premiere = true;

/* ---------- Accueil ---------- */
function accueil() {
  const d = donnees(), { avenir } = tri(d), e = avenir.find((x) => x.statut !== 'annule'), c = collecteEnCours(d), ouverts = d.besoins.filter((b) => !b.trouve);
  const quand = moment(), entree = premiere ? 'scene--entree' : ''; premiere = false;
  const annonce = d.annonce && html`${icone('cloche')}<span>${d.annonce.texte}</span>`;
  return {
    titre: 'Accueil', classe: 'accueil', corps: html`
<header class="entete entete--${quand}">${decor(quand, entree)}<div class="entete__dedans"><div class="entete__ligne"><span class="entete__logo"><img src="/app/img/logo.png" width="355" height="238" alt="Jouer et Planter"></span><button type="button" class="rond" data-action="prevenir" aria-label="Être prévenu des nouveautés">${icone('cloche')}</button><a class="rond" href="#/moi" aria-label="Mes événements et mes réglages">${icone('profil')}</a></div><h1>Jouer pour s’unir, planter pour demain.</h1></div></header>
<div class="page accueil__page">
  <section class="accueil__prochain">${e && html`<h2>Prochain rendez vous</h2>`}${e ? vedette(e) : sansDate('Pas encore de date annoncée')}
    ${avenir.length > 1 && html`<a class="suite" href="#/agenda">Voir les ${avenir.length} dates ${icone('fleche')}</a>`}</section>
  ${annonce && (d.annonce.lien ? html`<a class="annonce" href="${d.annonce.lien}">${annonce}${icone('fleche')}</a>` : html`<p class="annonce">${annonce}</p>`)}
  <section><h2 class="cache">Agir</h2><ul class="tuiles">
    <li><a class="tuile tuile--orange" href="#/don">${dessin('don')}<b>Faire un don</b><span>En une minute</span></a></li>
    <li><a class="tuile tuile--vert" href="#/aider/benevole">${dessin('benevole')}<b>Être bénévole</b><span>Même une heure</span></a></li>
    <li><a class="tuile tuile--bleu" href="#/aider/commune">${dessin('village')}<b>Une fête chez moi</b><span>Propose ton village</span></a></li>
    <li><button type="button" class="tuile" data-action="partager-appli">${dessin('parler')}<b>En parler</b><span>Partage l’appli</span></button></li></ul></section>
  ${c && html`<section class="carton carton--orange"><h2>${c.titre}</h2>${jauge(c)}<a class="btn btn--foret" href="#/don">Participer</a></section>`}
  ${ouverts.length > 0 && html`<section><h2>On cherche</h2><ul class="besoins">${ouverts.slice(0, 2).map(besoin)}</ul>${ouverts.length > 2 && html`<a class="suite" href="#/aider">Voir les ${ouverts.length} besoins ${icone('fleche')}</a>`}</section>`}
  ${d.actus.length > 0 && html`<section><h2>Les nouvelles</h2><div class="actus actus--une">${d.actus.slice(0, 3).map((a, i) => carteActu(a, i === 0))}</div>${d.actus.length > 3 && html`<a class="suite" href="#/actus">Toutes les nouvelles ${icone('fleche')}</a>`}</section>`}
  <section><h2>Où nous sommes passés</h2><a class="apercu" href="#/carte">${carteIllustree(lieux(), d.categories, ...(innerWidth > 700 ? [760, 420] : []))}<span><b>${pluriel(lieux().length, 'lieu', 'lieux')} sur la carte</b>${icone('fleche')}</span></a></section>
  <section class="carton carton--bleu"><h2>Grâce aux dons</h2><dl class="chiffres">${d.chiffres.map((x) => html`<div><dt>${x.texte}</dt><dd>${x.prefixe && html`<small>${x.prefixe}</small> `}${nombre(x.nombre)}</dd></div>`)}</dl><a class="btn btn--orange" href="#/don">${icone('coeur')} Soutenir la suite</a></section>
  <a class="suite" href="#/asso">Connaître l’association ${icone('fleche')}</a>
</div>` };
}

/* ---------- Agenda ---------- */
function agenda() {
  const { avenir, passes } = tri(donnees());
  let mois = '', groupes = [];
  for (const e of avenir) { const m = moisAnnee(e.debut); if (m !== mois) { groupes.push([m, []]); mois = m; } groupes.at(-1)[1].push(e); }
  return {
    titre: 'Agenda', corps: html`<div class="page etroit">${onglets('agenda')}
  ${avenir.length ? html`${groupes.map(([m, l]) => html`<section><h2 class="mois">${m}</h2>${agendaListe(l)}</section>`)}<button type="button" class="btn btn--clair" data-action="prevenir">${icone('cloche')} Me prévenir des prochaines dates</button>` : html`${sansDate('Pas encore de date annoncée')}<section><h2>Être prévenu</h2>${canaux()}</section>`}
  <a class="annonce annonce--verte" href="#/aider/commune">${icone('maison')}<span>Tu veux une fête dans ton village ?</span>${icone('fleche')}</a>
  ${passes.length > 0 && html`<details class="plus"><summary>Déjà passés (${passes.length})${icone('plus')}</summary>${agendaListe(passes)}</details>`}</div>` };
}

function ficheEvenement(id) {
  const d = donnees(), e = evenement(id), r = reponse(id);
  if (!e) {
    if (!r?.copie) return introuvable('Événement introuvable');
    return { titre: r.copie.titre, retour: '#/moi', corps: vide('Cet événement a été retiré', `${horaire(r.copie)}. Il n’est plus dans l’agenda de l’association.`, html`<button type="button" class="btn btn--clair" data-action="oublier" data-id="${id}">Retirer de mes événements</button>`) };
  }
  const fini = passe(e), annule = e.statut === 'annule', change = mesEvenements(d).find((x) => x.id === id)?.change, ou = lieuComplet(e);
  const plan = e.lat !== undefined && !e.lieu ? `${e.lat},${e.lng}` : ou;
  const oui = r && [r.personnes > 1 ? `Vous êtes ${r.personnes}` : 'Tu viens', r.aide && 'tu donnes un coup de main', r.trajet === 'propose' && `tu proposes ${pluriel(r.places, 'place', 'places')} en voiture`, r.trajet === 'cherche' && 'tu cherches une place en voiture'].filter(Boolean).join(', ');
  return {
    titre: e.titre, retour: '#/agenda', sansTitre: true, classe: !fini && !annule ? 'avec-barre' : '', corps: html`<article class="page fiche" style="--type:${typeDe(e).couleur}">
  ${e.photo && html`<img class="fiche__photo" src="${e.photo}" alt="">`}
  <div class="fiche__tete">${date(e)}<div><p class="fiche__type">${typeDe(e).nom}</p><h1>${e.titre}</h1></div></div>
  ${annule && html`<p class="annonce annonce--rouge">${icone('fermer')}<span>Cet événement est annulé.</span></p>`}
  ${change && html`<p class="annonce">${icone('cloche')}<span>La date ou le lieu a changé depuis ta réponse.</span></p>`}
  ${r && !fini && !annule && html`<div class="oui"><p>${icone('coche')}<b>C’est noté !</b> ${oui}.</p><div class="boutons"><button type="button" class="btn btn--petit btn--clair" data-action="venir" data-id="${id}">Modifier</button><button type="button" class="btn btn--petit btn--clair" data-action="ne-plus-venir" data-id="${id}">Je ne viens plus</button></div></div>`}
  <ul class="infos">
    <li>${icone('agenda')}<div><b>${horaire(e)}</b><span>${annule ? '' : dansCombien(e)}</span></div>${!fini && !annule && html`<button type="button" class="btn btn--petit btn--clair" data-action="calendrier" data-id="${id}">Ajouter</button>`}</li>
    <li>${icone('carte')}<div><b>${e.lieu || e.commune}</b><span>${e.lieu && e.commune}</span></div><a class="btn btn--petit btn--clair" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(plan)}" ${externe}>Y aller</a></li>
    ${combien(id) > 1 && html`<li>${icone('gens')}<div><b>${nombre(combien(id))} personnes ${fini ? 'inscrites' : 'viennent'}</b></div></li>`}
    ${e.apporter && html`<li>${icone('pousse')}<div><b>À apporter</b><span>${e.apporter}</span></div></li>`}</ul>
  ${e.description && html`<div class="recit">${enrichir(e.description)}</div>`}
  <div class="boutons">${e.inscription && !fini && !annule && html`<a class="btn btn--orange" href="${e.inscription}" ${externe}>Réserver en ligne</a>`}<button type="button" class="btn btn--clair" data-action="partager-evenement" data-id="${id}">${icone('partage')} Inviter des amis</button></div>
  </article>${!fini && !annule && !r && html`<div class="barre"><div><button type="button" class="btn btn--vert btn--gros" data-action="venir" data-id="${id}">J’y vais</button></div></div>`}`,
    apres: () => { marquerVu('evenements', id); if (change) vuChangement(e); },
  };
}

/* ---------- Nouvelles ---------- */
const actus = () => ({
  titre: 'Les nouvelles', retour: '#/', corps: html`<div class="page etroit">${donnees().actus.length ? html`<div class="actus">${donnees().actus.map((a, i) => carteActu(a, i === 0))}</div>` : vide('Pas encore de nouvelles', 'Elles arriveront ici.')}
  <button type="button" class="btn btn--clair" data-action="prevenir">${icone('cloche')} Recevoir les nouvelles</button></div>`,
});
function ficheActu(id) {
  const a = actu(id);
  if (!a) return introuvable('Nouvelle introuvable');
  return {
    titre: a.titre, retour: '#/actus', sansTitre: true,
    corps: html`<article class="page fiche recit">${a.photo && html`<img class="fiche__photo" src="${a.photo}" alt="">`}<div><p class="fiche__date">${dateSimple(a.date)}</p><h1>${a.titre}</h1></div>
  ${a.corps ? enrichir(a.corps) : html`<p>${a.resume}</p>`}
  <div class="boutons"><button type="button" class="btn btn--clair" data-action="partager-actu" data-id="${id}">${icone('partage')} Partager</button><a class="btn btn--orange" href="#/don">${icone('coeur')} Faire un don</a></div></article>`,
    apres: () => marquerVu('actus', id),
  };
}

/* ---------- Dons (vouvoiement, comme sur le site) ---------- */
function don() {
  const c = collecteEnCours(donnees());
  return {
    titre: 'Faire un don', sansTitre: true, classe: 'vue-don', corps: html`<div class="bande">${decor('jour')}</div><div class="page etroit">
  <section class="carton carton--orange carton--don"><h1>${c ? c.titre : 'Votre don devient une fête et des graines'}</h1>${c?.texte && html`<p>${c.texte}</p>`}${c && jauge(c)}${c?.fin && html`<p>Jusqu’au ${dateSimple(c.fin)}.</p>`}
  <a class="btn btn--foret btn--gros" href="${HELLOASSO}" ${externe}>${icone('coeur')} Donner maintenant</a><p class="petit">Vous choisissez le montant, une fois ou chaque mois. Paiement sécurisé sur HelloAsso, qui reverse tout à l’association.</p></section>
  <section><h2>À quoi sert votre don</h2><ul class="usages"><li>${fleur(['#4e9b24'])}<span>Des <b>plants d’arbres</b></span></li><li>${fleur(['#fd9a08'])}<span>Du <b>matériel pédagogique</b> pour les enfants</span></li><li>${fleur(['#ff1fa8'])}<span>Des <b>repas solidaires</b> dans nos campagnes</span></li></ul></section>
  <section><h2>Aider sans donner d’argent</h2><ul class="liens">
    <li><button type="button" data-action="partager-don">${icone('partage')}<span><b>Envoyer le lien à vos proches</b>WhatsApp, SMS, email</span></button></li>
    <li><button type="button" data-action="stand">${icone('qr')}<span><b>Montrer le code à scanner</b>Sur un marché ou pendant une fête</span></button></li>
    <li><a href="#/aider">${icone('gens')}<span><b>Donner du temps ou du matériel</b>Voir ce que nous cherchons</span></a></li></ul></section></div>` };
}

/* ---------- Carte ---------- */
function carte() {
  const d = { ...donnees(), lieux: lieux() };
  return {
    titre: 'Où nous sommes passés', classe: 'vue-carte',
    corps: html`<div class="page"><div class="filtres" role="group" aria-label="Filtrer la carte">
  ${Object.entries(d.categories).map(([k, c]) => { const n = d.lieux.filter((l) => l.cat.includes(k)).length; return html`<button type="button" data-filtre="${k}" aria-pressed="true" ${!n && brut('disabled')}>${fleur([c.couleur])}<span>${c.nom}<small>${n ? pluriel(n, 'lieu', 'lieux') : c.etat || 'bientôt'}</small></span></button>`; })}</div>
  <div class="plan" id="plan" role="region" aria-label="Carte des actions"></div>
  <div class="ligne"><label class="cache" for="ville">Chercher un village</label><input id="ville" type="search" placeholder="Chercher un village" autocomplete="off"><button type="button" class="btn btn--clair" id="pres">${icone('lieu')} Près de moi</button></div>
  <ul class="villes" id="villes"></ul>
  <p class="note">Mise à jour le ${dateSimple(d.carteMaj)}. <a href="#/aider/commune">Ton village n’y est pas ? Propose le.</a></p></div>`,
    apres: (el) => { let fin = () => {}, parti = false; import('./carte.js').then((m) => { if (!parti) fin = m.ouvrirCarte(el, d); }); return () => { parti = true; fin(); }; },
  };
}

/* ---------- Aider ---------- */
const champ = (nom, libelle, { type = 'text', requis = false, aide = '', valeur = '', auto = '', mode = '' } = {}) => html`<label>${libelle}${!requis && html` <small>facultatif</small>`}<input name="${nom}" type="${type}" value="${valeur}" ${requis && brut('required')} ${auto && brut(`autocomplete="${auto}"`)} ${mode && brut(`inputmode="${mode}"`)} placeholder="${aide}"></label>`;
const zoneTexte = (nom, libelle, { aide = '', requis = false } = {}) => html`<label>${libelle}${!requis && html` <small>facultatif</small>`}<textarea name="${nom}" rows="3" placeholder="${aide}" ${requis && brut('required')}></textarea></label>`;
const cases = (nom, titre, liste) => html`<fieldset><legend>${titre}</legend><div class="puces">${liste.map((x) => html`<label><input type="checkbox" name="${nom}" value="${x}"><span>${x}</span></label>`)}</div></fieldset>`;
/** Les mêmes trois champs partout, déjà remplis si la personne les a donnés une fois. */
export const coordonnees = ({ requis = true, nom = 'Ton prénom et ton nom' } = {}) => html`${champ('nom', nom, { requis: true, auto: 'name', valeur: moi().nom })}${champ('contact', 'Ton téléphone ou ton email', { requis, auto: 'email', valeur: moi().contact })}`;
const formulaire = (type, contenu, bouton = 'Envoyer à l’équipe', attributs = '') => html`<form class="formulaire" data-envoi="demande" data-type="${type}" novalidate ${brut(attributs)}>${contenu}<input class="piege" name="siteweb" tabindex="-1" autocomplete="off" aria-hidden="true"><p class="retour retour--erreur" role="alert"></p><button class="btn btn--vert btn--gros">${bouton}</button><p class="note">${direct() ? 'Seule l’équipe voit ce message. Il est effacé au bout d’un an.' : 'Le message s’ouvre dans ton application d’email, prêt à partir.'}</p></form>`;
export { formulaire };

const AIDES = {
  benevole: () => ({ titre: 'Devenir bénévole', corps: html`<p class="chapeau">Laisse tes coordonnées, l’équipe te rappelle.</p>${formulaire('benevole', html`${coordonnees()}${champ('commune', 'Ta commune', { auto: 'address-level2', valeur: moi().commune })}
    ${cases('envies', 'Ce qui te plairait', ['Installer', 'Accueillir', 'Servir le repas', 'Planter', 'Animer', 'Photo et vidéo', 'Réseaux sociaux', 'Trouver des partenaires'])}${zoneTexte('mot', 'Un mot pour l’équipe')}`)}
    <p class="note"><a href="/documents/fiche-benevole-jouer-et-planter.pdf" ${externe}>Voir la fiche bénévole (PDF)</a></p>` }),
  commune: () => ({ titre: 'Une fête dans mon village', corps: html`<p class="chapeau">Un banquet gratuit, des graines pour chacun et des arts de rue. Propose ton village, que tu sois habitant, élu ou association.</p>${formulaire('commune', html`${champ('commune', 'Le village', { requis: true, valeur: moi().commune })}${coordonnees()}
    ${zoneTexte('mot', 'Pourquoi ce village ?')}`, 'Proposer mon village')}` }),
  artiste: () => ({ titre: 'Jouer avec nous', corps: html`<p class="chapeau">Musique, conte, théâtre : nos artistes jouent dans la rue et donnent des graines au public.</p>${formulaire('artiste', html`${coordonnees({ nom: 'Ton nom ou celui du groupe' })}${champ('art', 'Ton art', { requis: true, aide: 'accordéon, conte, marionnettes…' })}${champ('lien', 'Un lien pour te voir ou t’écouter', { type: 'url', aide: 'https://' })}${zoneTexte('mot', 'Présente toi')}`)}
    <p class="note"><a href="/documents/charte-des-artistes-jouer-et-planter.pdf" ${externe}>Lire la charte des artistes (PDF)</a></p>` }),
  message: () => ({ titre: 'Écrire à l’équipe', corps: html`${formulaire('message', html`${coordonnees()}${zoneTexte('mot', 'Ton message', { requis: true })}`)}` }),
};
function aider(sujet) {
  if (Object.hasOwn(AIDES, sujet || '')) { const v = AIDES[sujet](); return { titre: v.titre, retour: '#/aider', corps: html`<div class="page etroit">${v.corps}</div>` }; }
  const ouverts = donnees().besoins.filter((b) => !b.trouve);
  return { titre: 'Aider', corps: html`<div class="page etroit"><div class="vignette">${decor('jour', '', '560 268 330 150')}</div>
  ${ouverts.length > 0 && html`<section><h2>On cherche en ce moment</h2><ul class="besoins">${ouverts.map(besoin)}</ul></section>`}
  <section>${ouverts.length > 0 && html`<h2>Autres façons d’aider</h2>`}<ul class="liens">
    <li><a href="#/aider/benevole">${icone('gens')}<span><b>Devenir bénévole</b>Une heure, une journée ou toute l’année</span></a></li>
    <li><a href="#/aider/commune">${icone('maison')}<span><b>Une fête dans mon village</b>Banquet gratuit, graines et arts de rue</span></a></li>
    <li><a href="#/aider/artiste">${icone('note')}<span><b>Jouer avec nous</b>Musique, conte, théâtre</span></a></li>
    <li><button type="button" data-action="proposer-aide">${icone('plus')}<span><b>Prêter ou donner du matériel</b>Tables, camion, outils, graines…</span></button></li>
    <li><button type="button" data-action="partager-appli">${icone('partage')}<span><b>En parler autour de moi</b>Partager l’appli</span></button></li>
    <li><a href="#/don">${icone('coeur')}<span><b>Faire un don</b>Une fois ou chaque mois</span></a></li></ul></section></div>` };
}

/* ---------- Mes événements ---------- */
/** Toutes les façons d'être prévenu, au même endroit. */
export const canaux = () => html`<ul class="liens" data-canaux>
  <li data-alertes hidden><button type="button" data-action="alertes">${icone('cloche')}<span><b>Alertes sur ce téléphone</b><span data-alertes-etat></span></span><i class="bascule" aria-hidden="true"></i></button></li>
  <li><button type="button" data-action="abonner-agenda">${icone('agenda')}<span><b>Dans mon calendrier</b>Les dates arrivent toutes seules</span></button></li>
  <li><a href="${WHATSAPP}" ${externe}>${icone('message')}<span><b>Sur WhatsApp</b>La chaîne de l’association</span></a></li>
  <li><button type="button" data-action="newsletter">${icone('email')}<span><b>Par email</b>La newsletter</span></button></li></ul>`;
function monCoin() {
  const l = mesEvenements(donnees()), avenir = l.filter((e) => !passe(e)), passes = l.filter(passe).reverse();
  return {
    titre: 'Mes événements', corps: html`<div class="page etroit">${onglets('moi')}
  ${avenir.length ? agendaListe(avenir) : html`<div class="attente-date"><div><h2>Rien de prévu</h2><p>Touche « J’y vais » sur un événement et il s’affiche ici.</p></div><a class="btn btn--vert" href="#/agenda">Voir l’agenda</a></div>`}
  ${passes.length > 0 && html`<details class="plus"><summary>J’y étais (${passes.length})${icone('plus')}</summary>${agendaListe(passes)}</details>`}
  <section><h2>Être prévenu</h2>${canaux()}</section>
  <section><h2>L’appli</h2><ul class="liens">
    <li data-installer hidden><button type="button" data-action="installer">${icone('telephone')}<span><b>Installer l’appli</b>Sur l’écran d’accueil</span></button></li>
    <li><a href="#/aider/message">${icone('crayon')}<span><b>Écrire à l’équipe</b>Une question, une idée</span></a></li>
    <li><a href="#/asso">${icone('etoile')}<span><b>L’association</b>Valeurs, questions, documents</span></a></li>
    <li><a href="#/equipe">${icone('cadenas')}<span><b>Espace équipe</b>Publier et voir les inscrits</span></a></li></ul></section>
  ${(moi().nom || l.length > 0) && html`<p class="note">${moi().nom && html`Inscrit au nom de <b>${moi().nom}</b>. `}<button type="button" class="lien" data-action="effacer">Effacer mes informations</button></p>`}</div>` };
}

/* ---------- L'association ---------- */
const QUESTIONS = [
  ['Quel est le but de l’association ?', 'Que chaque être humain se sente bien. Pour y arriver, nous sommes convaincus de deux valeurs : jouer et planter.'],
  ['Que veut dire « Jouer » ?', 'Développer notre imagination, pour nous libérer de nos croyances. Concrètement, nous offrons des jeux de société et faisons intervenir des artistes gratuitement dans les écoles. Nous transformons les places de villages en lieux de fête.'],
  ['Que veut dire « Planter » ?', 'L’activité physique de planter des plantes responsables et respectueuses de l’environnement. Nous donnons des graines comestibles dans chaque village, et nous cultivons nos propres plantations pour offrir des récoltes saines et gratuites lors de nos événements.'],
  ['Les fêtes sont vraiment gratuites ?', 'Oui. La joie et les repas partagés sont totalement gratuits.'],
  ['Où intervient l’association ?', 'Dans tous les villages de France, quels qu’ils soient, avec une priorité aux zones isolées ou aux forêts brûlées.'],
  ['À quoi sert mon don ?', 'Il finance les plants d’arbres, le matériel pédagogique pour les enfants et les repas solidaires dans nos campagnes. HelloAsso n’applique aucun frais sur le don et le reverse en intégralité.'],
  ['Donner chaque mois, c’est possible ?', 'Oui. Le formulaire HelloAsso propose un don mensuel ou ponctuel, avec le montant de ton choix.'],
];
const DOCUMENTS = [['statuts', 'Statuts'], ['reglement-interieur', 'Règlement intérieur'], ['charte-des-fetes', 'Charte des fêtes'], ['charte-des-artistes', 'Charte des artistes'], ['convention-partenariat-agricole', 'Contrat des agriculteurs'], ['fiche-benevole', 'Fiche bénévole']];
const asso = () => ({
  titre: 'L’association', retour: '#/', corps: html`<div class="page etroit"><p class="chapeau">L’histoire d’un thérapeute et d’un paysagiste qui ont voulu construire un mouvement d’action dans la paix.</p>
  <section><h2>Nos engagements</h2><ol class="engagements"><li>Priorité aux zones isolées ou aux forêts brûlées.</li><li>Cultiver la paix comme premier moteur de changement.</li><li>N’avoir aucun but lucratif ou personnel.</li><li>Planter ou semer des plantes respectueuses de l’environnement.</li></ol></section>
  <section><h2>Vos questions</h2><div class="questions">${QUESTIONS.map(([q, r]) => html`<details><summary>${q}${icone('plus')}</summary><p>${r}</p></details>`)}</div></section>
  <section><h2>Plus d’infos</h2><ul class="liens"><li><a href="#/carte">${icone('carte')}<span><b>La carte de nos actions</b>${pluriel(lieux().length, 'lieu', 'lieux')}</span></a></li><li><a href="#/actus">${icone('email')}<span><b>Les nouvelles</b>Tout ce qui s’est passé</span></a></li><li><a href="/">${icone('fleche')}<span><b>Le site</b>joueretplanter.com</span></a></li></ul></section>
  <details class="plus"><summary>Statuts et documents${icone('plus')}</summary><ul class="liens">${DOCUMENTS.map(([f, n]) => html`<li><a href="/documents/${f}-jouer-et-planter.pdf" ${externe}>${icone('document')}<span><b>${n}</b>PDF</span></a></li>`)}</ul></details>
  <section><h2>Nous écrire</h2><ul class="liens"><li><a href="#/aider/message">${icone('crayon')}<span><b>Envoyer un message</b>L’équipe te répond</span></a></li><li><a href="mailto:${EMAIL}">${icone('email')}<span><b>Par email</b>${EMAIL}</span></a></li></ul></section></div>`,
});

export const VUES = { '': accueil, agenda, evenement: ficheEvenement, actus, actu: ficheActu, don, carte, aider, moi: monCoin, asso };
export const adressePartage = (x) => (x.lien && x.lien.startsWith('/') ? SITE + x.lien : `${SITE}/partage/${x.id}/`);
export { AGENDA_ICS };
