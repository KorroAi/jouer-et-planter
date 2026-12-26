// Les écrans de l'appli. Chaque vue rend { titre, corps, classe?, retour?, apres? }.
import { $, $$, aujourdhui, brut, dansCombien, dateLongue, dateSimple, enDate, enrichir, fleur, heure, horaire, html, icone, jourCourt, joursDepuis, lieuComplet, moisAnnee, moisCourt, nombre, passe, pluriel, simplifier } from './noyau.js';
import { actu, donnees, evenement, estHorsLigne, lieux } from './donnees.js';
import { ETAPES, estNouveau, etape, marquerVu, mesEvenements, moi, reponse, vuChangement } from './moi.js';
import { animerJardin, jardinHtml } from './jardin.js';
import { AGENDA_ICS, EMAIL, HELLOASSO, HELLOASSO_CADRE, SITE, WHATSAPP } from './config.js';

export const TYPES = {
  fete: { nom: 'Fête de village', couleur: '#ff1fa8' }, artiste: { nom: 'Artistes de rue', couleur: '#fd9a08' },
  plantation: { nom: 'Plantation', couleur: '#1c5a12' }, rencontre: { nom: 'Rencontre', couleur: '#2b2f9e' }, autre: { nom: 'Événement', couleur: '#4fc3f7' },
};
export const BESOINS = { materiel: 'Matériel', temps: 'Coup de main', transport: 'Transport', autre: 'Autre' };
const externe = brut('target="_blank" rel="noopener"');

/* ---------- Morceaux réutilisés ---------- */
const etiquetteReponse = (e) => {
  const r = e.reponse || reponse(e.id);
  if (e.statut === 'annule') return html`<span class="tampon tampon--rouge">Annulé</span>`;
  if (r === 'viens') return html`<span class="tampon">${passe(e) ? 'J’y étais' : 'J’y vais'}</span>`;
  if (r === 'interesse') return html`<span class="tampon tampon--bleu">Ça me tente</span>`;
  return '';
};
/** Un événement est un sachet de graines : papier kraft, fermeture, étiquette ronde avec la date. */
export const sachet = (e, { mien = false } = {}) => html`
<a class="sachet ${passe(e) && 'sachet--passe'} ${e.statut === 'annule' && 'sachet--annule'}" href="#/evenement/${e.id}" style="--type:${TYPES[e.type].couleur}">
  <span class="sachet__pastille"><b>${enDate(e.debut).getDate()}</b><span>${moisCourt(e.debut)}</span></span>
  <span class="sachet__texte">
    <span class="sachet__type">${TYPES[e.type].nom}${estNouveau('evenements', e.id) && html` <i class="neuf">Nouveau</i>`}</span>
    <strong>${e.titre}</strong>
    <span>${jourCourt(e.debut)} ${heure(e.debut)}, ${e.commune}</span>
    <span class="sachet__etat">${mien && e.change ? html`<i class="alerte">La date ou le lieu a changé</i>` : dansCombien(e)}</span>
  </span>${etiquetteReponse(e)}
</a>`;

const carteActu = (a) => html`
<a class="actu" href="#/actu/${a.id}">
  ${a.photo ? html`<img src="${a.photo}" alt="" loading="lazy" decoding="async">` : html`<span class="actu__fleur">${fleur(['#fd9a08', '#2b2f9e'])}</span>`}
  <span class="actu__texte"><small>${dateSimple(a.date)}${estNouveau('actus', a.id) && html` <i class="neuf">Nouveau</i>`}</small><strong>${a.titre}</strong><span>${a.resume}</span></span>
</a>`;

export const jauge = (c) => {
  const p = Math.min(100, Math.round((c.recolte / c.objectif) * 100));
  return html`<div class="jauge" role="img" aria-label="${nombre(c.recolte)} euros récoltés sur ${nombre(c.objectif)}, soit ${p} pour cent">
  <div class="jauge__piste"><div class="jauge__tige" style="width:${Math.max(3, p)}%"><span>${fleur(['#fd9a08'])}</span></div></div>
  <div class="jauge__nombres"><b>${nombre(c.recolte)} €</b><span>sur ${nombre(c.objectif)} €</span></div></div>`;
};
export const collecteEnCours = (d) => (d.campagne && (!d.campagne.fin || d.campagne.fin >= aujourdhui()) ? d.campagne : null);

const suivre = html`<div class="boutons">
  <button type="button" class="btn btn--clair" data-action="abonner-agenda">${icone('agenda')} Recevoir l’agenda</button>
  <a class="btn btn--clair" href="${WHATSAPP}" ${externe}>${icone('message')} Chaîne WhatsApp</a></div>`;

const fleursVillages = (d) => lieux(d).map((l) => {
  const cats = [...new Set(l.cat)];
  return { nom: l.nom, detail: cats.map((c) => d.categories[c].nom.replace(/^Nos |^Lieux de nos /, '').toLowerCase()).join(', '), couleurs: cats.map((c) => d.categories[c].couleur), hauteur: l.lat, lng: l.lng };
}).sort((a, b) => a.lng - b.lng);

const vide = (titre, texte, suite = '') => html`<div class="vide">${fleur(['#e9c98f'], { tige: 46 })}<h2>${titre}</h2><p>${texte}</p>${suite}</div>`;
const introuvable = (quoi) => ({ titre: 'Introuvable', retour: '#/', corps: vide(quoi, 'Cette page a peut être été retirée par l’association.', html`<a class="btn btn--orange" href="#/">Revenir à l’accueil</a>`) });
const tri = (d) => ({ avenir: d.evenements.filter((e) => !passe(e)), passes: d.evenements.filter(passe).reverse() });

/* ---------- Accueil ---------- */
function accueil() {
  const d = donnees(), fleurs = fleursVillages(d), { avenir } = tri(d), c = collecteEnCours(d);
  const ouverts = d.besoins.filter((b) => !b.trouve), aSoigner = moi().plantations.filter(aArroser);
  return {
    titre: 'Accueil', classe: 'accueil',
    corps: html`
<section class="affiche">
  <div class="affiche__texte"><span class="affiche__logo"><img src="/app/img/logo.png" width="355" height="238" alt="Jouer et Planter"></span>
  <h1>Jouer pour s’unir, planter pour demain.</h1></div>
  ${jardinHtml(fleurs, { etiquette: 'Le jardin des villages : chaque fleur joue une note', legende: 'Chaque fleur est un village où l’association est passée. Touche la, elle joue.' })}
</section>
<div class="page accueil__grille">
  ${d.annonce && html`<${brut(d.annonce.lien ? 'a' : 'p')} class="annonce" ${d.annonce.lien && brut(`href="${html`${d.annonce.lien}`}"`)}>${icone('cloche')}<span>${d.annonce.texte}</span>${d.annonce.lien && icone('fleche')}</${brut(d.annonce.lien ? 'a' : 'p')}>`}
  ${aSoigner.length > 0 && html`<a class="annonce annonce--eau" href="#/moi">${icone('goutte')}<span>${aSoigner.length === 1 ? html`${aSoigner[0].nom} a soif aujourd’hui.` : `${aSoigner.length} de tes plantations ont soif aujourd’hui.`}</span>${icone('fleche')}</a>`}
  <section class="bloc bloc--agenda"><div class="bloc__titre"><h2>${avenir.length ? 'Prochains rendez vous' : 'La prochaine fête'}</h2>${avenir.length > 0 && html`<a href="#/agenda">Tout l’agenda</a>`}</div>
    ${avenir.length ? html`<div class="sachets">${avenir.slice(0, 3).map((e) => sachet(e))}</div>`
      : html`<div class="prochaine"><p><b>Les dates et les lieux se préparent.</b> Au programme : banquet gratuit, spectacle vivant et graines données. Reçois la date dès qu’elle est fixée.</p>${suivre}</div>`}
  </section>
  <section class="bloc chiffres"><h2>Grâce aux dons</h2><dl>${d.chiffres.map((x) => html`<div><dt>${x.texte}</dt><dd>${x.prefixe && html`<small>${x.prefixe}</small> `}${nombre(x.nombre)}</dd></div>`)}</dl></section>
  <section class="bloc don-court"><h2>${c ? c.titre : 'Chaque don devient une graine de bonheur'}</h2>${c ? jauge(c) : html`<p>Plants d’arbres, matériel pour les enfants, repas solidaires dans nos campagnes.</p>`}<a class="btn btn--foret" href="#/don">${icone('coeur')} Faire un don</a></section>
  <section class="bloc bloc--actus"><div class="bloc__titre"><h2>Les nouvelles</h2><a href="#/actus">Toutes les nouvelles</a></div>${d.actus.length ? html`<div class="actus">${d.actus.slice(0, 3).map(carteActu)}</div>` : html`<p>Les premières nouvelles arrivent bientôt.</p>`}</section>
  <section class="bloc bloc--aider"><div class="bloc__titre"><h2>Donner un coup de main</h2></div><ul class="liens">
    ${ouverts.length > 0 && html`<li><a href="#/aider/besoins">${icone('gens')}<span><b>On cherche</b>${ouverts.slice(0, 2).map((b) => b.titre).join(', ')}${ouverts.length > 2 && '…'}</span></a></li>`}
    <li><a href="#/aider/benevole">${icone('pousse')}<span><b>Devenir bénévole</b>Une heure, un week end ou toute l’année</span></a></li>
    <li><a href="#/aider/commune">${icone('maison')}<span><b>Ma commune veut une fête</b>Propose ton village</span></a></li>
    <li><a href="#/aider/artiste">${icone('note')}<span><b>Jouer avec nous</b>Musique, conte, théâtre</span></a></li>
    <li><a href="#/asso">${icone('etoile')}<span><b>L’association</b>Valeurs, questions, documents</span></a></li></ul></section>
</div>`,
    apres: (el) => animerJardin($('.jardin', el), fleurs),
  };
}

/* ---------- Agenda ---------- */
function agenda(onglet = 'avenir') {
  const d = donnees(), { avenir, passes } = tri(d), miens = mesEvenements(d);
  const listes = { avenir, miens: [...miens.filter((e) => !passe(e)), ...miens.filter(passe).reverse()], passes };
  if (!listes[onglet]) onglet = 'avenir';
  const liste = listes[onglet];
  let mois = '';
  const corps = liste.map((e) => { const m = moisAnnee(e.debut), t = m !== mois && html`<h2 class="mois">${m}</h2>`; mois = m; return html`${t}${sachet(e, { mien: onglet === 'miens' })}`; });
  const rien = {
    avenir: vide('Aucune date annoncée pour le moment', 'Les prochaines fêtes se préparent. Abonne toi et la date arrivera toute seule dans ton calendrier.', suivre),
    miens: vide('Ton agenda est vide', 'Touche « J’y vais » sur un événement et il apparaîtra ici, même sans connexion.', html`<a class="btn btn--orange" href="#/agenda">Voir les événements</a>`),
    passes: vide('Pas encore de souvenirs', 'Les événements terminés seront rangés ici.'),
  };
  return {
    titre: 'Agenda', corps: html`<div class="page">
  <nav class="onglets" aria-label="Choisir une liste">${[['avenir', 'À venir'], ['miens', 'Mes événements'], ['passes', 'Passés']].map(([id, nom]) => html`<a href="#/agenda${id === 'avenir' ? '' : '/' + id}" ${id === onglet && brut('aria-current="page"')}>${nom}${listes[id].length > 0 && html` <span>${listes[id].length}</span>`}</a>`)}</nav>
  ${liste.length ? html`<div class="sachets sachets--liste">${corps}</div>${onglet === 'avenir' && html`<div class="bande"><p><b>Ne rate aucune date.</b> Les nouveaux événements arrivent tout seuls dans ton calendrier.</p>${suivre}</div>`}` : rien[onglet]}
</div>` };
}

function ficheEvenement(id) {
  const d = donnees(), e = evenement(id), mien = moi().evenements[id];
  if (!e) {
    if (!mien) return introuvable('Événement introuvable');
    return { titre: mien.copie.titre, retour: '#/agenda/miens', corps: vide(mien.copie.titre, `${horaire(mien.copie)}. Cet événement n’est plus dans l’agenda de l’association.`, html`<button type="button" class="btn btn--clair" data-action="oublier" data-id="${id}">Retirer de mes événements</button>`) };
  }
  const fini = passe(e), annule = e.statut === 'annule', r = reponse(id), t = TYPES[e.type], change = mesEvenements(d).find((x) => x.id === id)?.change;
  const ou = lieuComplet(e), plan = e.lat !== undefined ? `${e.lat},${e.lng}` : ou;
  return {
    titre: e.titre, retour: '#/agenda', sansTitre: true,
    corps: html`<article class="page fiche fiche--evenement" style="--type:${t.couleur}">
  <div class="grand-sachet">${e.photo && html`<img class="grand-sachet__photo" src="${e.photo}" alt="">`}
    <div class="grand-sachet__fermeture"></div>
    <div class="grand-sachet__corps"><span class="sachet__pastille sachet__pastille--grande"><b>${enDate(e.debut).getDate()}</b><span>${moisCourt(e.debut)}</span></span>
      <p class="sachet__type">${t.nom}</p><h1>${e.titre}</h1><p class="fiche__etat">${annule ? 'Cet événement est annulé.' : dansCombien(e)}</p></div>
  </div><div class="fiche__suite">
  ${change && html`<p class="annonce">${icone('cloche')}<span>La date ou le lieu a changé depuis ta réponse.</span></p>`}
  <dl class="infos">
    <div>${icone('agenda')}<dt>Quand</dt><dd>${horaire(e)}</dd></div>
    <div>${icone('carte')}<dt>Où</dt><dd>${ou}<br><a href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(plan)}" ${externe}>Itinéraire</a></dd></div>
    ${e.apporter && html`<div>${icone('pousse')}<dt>À apporter</dt><dd>${e.apporter}</dd></div>`}
  </dl>
  ${!annule && html`<div class="reponses" role="group" aria-label="Ma réponse">
    <button type="button" class="btn ${r === 'viens' ? 'btn--vert' : 'btn--clair'}" data-action="repondre" data-id="${id}" data-statut="viens" aria-pressed="${r === 'viens' ? 'true' : 'false'}">${icone('coche')} ${fini ? 'J’y étais' : 'J’y vais'}</button>
    ${!fini && html`<button type="button" class="btn ${r === 'interesse' ? 'btn--bleu' : 'btn--clair'}" data-action="repondre" data-id="${id}" data-statut="interesse" aria-pressed="${r === 'interesse' ? 'true' : 'false'}">${icone('etoile')} Ça me tente</button>`}
  </div><p class="note">Ta réponse reste sur ton téléphone. ${!fini && html`Pour prévenir l’équipe, <button type="button" class="lien" data-action="prevenir" data-id="${id}">écris lui un mot</button>.`}</p>`}
  ${e.description && html`<div class="recit">${enrichir(e.description)}</div>`}
  <div class="boutons">
    ${e.inscription && !fini && !annule && html`<a class="btn btn--orange" href="${e.inscription}" ${externe}>S’inscrire</a>`}
    ${!fini && !annule && html`<button type="button" class="btn btn--clair" data-action="calendrier" data-id="${id}">${icone('agenda')} Ajouter à mon calendrier</button>`}
    <button type="button" class="btn btn--clair" data-action="partager-evenement" data-id="${id}">${icone('partage')} Partager</button>
    ${!fini && !annule && html`<a class="btn btn--clair" href="#/aider/benevole/${id}">${icone('gens')} Aider ce jour là</a>`}
  </div></div>
</article>`,
    apres: () => { marquerVu('evenements', id); if (change) vuChangement(e); },
  };
}

/* ---------- Nouvelles ---------- */
const actus = () => ({
  titre: 'Les nouvelles', retour: '#/', corps: html`<div class="page"><div class="actus actus--liste">${donnees().actus.map(carteActu)}</div>
  ${!donnees().actus.length && vide('Pas encore de nouvelles', 'Elles arriveront ici.')}${newsletter()}</div>`,
});
function ficheActu(id) {
  const a = actu(id);
  if (!a) return introuvable('Nouvelle introuvable');
  return {
    titre: a.titre, retour: '#/actus', sansTitre: true,
    corps: html`<article class="page fiche recit"><p class="fiche__date">${dateSimple(a.date)}</p><h1>${a.titre}</h1>
  ${a.photo && html`<img class="fiche__photo" src="${a.photo}" alt="">`}${a.corps ? enrichir(a.corps) : html`<p>${a.resume}</p>`}
  <div class="boutons"><button type="button" class="btn btn--clair" data-action="partager-actu" data-id="${id}">${icone('partage')} Partager</button><a class="btn btn--orange" href="#/don">${icone('coeur')} Faire un don</a></div></article>`,
    apres: () => marquerVu('actus', id),
  };
}
const newsletter = () => html`<form class="bande bande--bleue" data-envoi="newsletter"><h2>Les nouvelles par email</h2><p>Reçois chaque action de l’association. Désinscription en un clic.</p>
  <div class="ligne"><label class="cache" for="nl">Ton adresse email</label><input id="nl" name="EMAIL" type="email" required autocomplete="email" placeholder="ton adresse email"><button class="btn btn--orange">Je m’inscris</button></div><p class="retour" role="status"></p></form>`;

/* ---------- Dons (vouvoiement, comme sur le site) ---------- */
function don() {
  const d = donnees(), c = collecteEnCours(d);
  return {
    titre: 'Faire un don', classe: 'vue-don', sansTitre: true,
    corps: html`
<section class="don-tete"><h1>Transformer chaque don en graine de bonheur</h1>
  <p>Votre don finance les plants d’arbres, le matériel pédagogique pour les enfants et les repas solidaires dans nos campagnes.</p>
  <a class="btn btn--foret btn--gros" href="${HELLOASSO}" ${externe} data-don>${icone('coeur')} Donner sur HelloAsso</a>
  <p class="note">Don ponctuel ou mensuel, montant libre. HelloAsso reverse l’intégralité de votre don à l’association.</p></section>
<div class="page">
  ${c && html`<section class="bande"><h2>${c.titre}</h2>${c.texte && html`<p>${c.texte}</p>`}${jauge(c)}${c.fin && html`<p class="note">Jusqu’au ${dateSimple(c.fin)}.</p>`}</section>`}
  <section class="don-cadre"><h2>Donner sans quitter l’appli</h2>${estHorsLigne()
    ? html`<p>Le formulaire a besoin d’une connexion. Il s’affichera dès votre retour en ligne.</p>`
    : html`<iframe title="Formulaire de don HelloAsso" src="${HELLOASSO_CADRE}" loading="lazy" allow="payment"></iframe><p class="note">Le formulaire ne s’affiche pas ? <a href="${HELLOASSO}" ${externe}>Ouvrez le sur HelloAsso</a>.</p>`}</section>
  <section class="bande bande--verte"><h2>Vous avez donné ? Merci !</h2><p>Plantez une fleur dans votre jardin pour vous en souvenir. Rien n’est envoyé, elle reste sur votre téléphone.</p><button type="button" class="btn btn--orange" data-action="jai-donne">${icone('pousse')} Planter ma fleur</button></section>
  <section><h2>Faire grandir la collecte</h2><p>Parler de l’association autour de soi aide autant qu’un don.</p><ul class="liens">
    <li><button type="button" data-action="partager-don">${icone('partage')}<span><b>Partager le lien de don</b>WhatsApp, SMS, email</span></button></li>
    <li><button type="button" data-action="stand">${icone('qr')}<span><b>Code à scanner en grand</b>Pour un marché, une fête, un concert</span></button></li>
    <li><a href="#/aider/besoins">${icone('gens')}<span><b>Donner autrement</b>Du matériel, du temps, un trajet</span></a></li></ul></section>
</div>`,
    apres: (el) => {
      // HelloAsso indique la hauteur de son formulaire
      const f = $('iframe', el), h = (e) => { const x = Number(e.data?.height); if (f && e.origin === 'https://www.helloasso.com' && x > 200 && x < 6000) f.style.height = x + 'px'; };
      addEventListener('message', h);
      return () => removeEventListener('message', h);
    },
  };
}

/* ---------- Carte ---------- */
function carte() {
  const d = { ...donnees(), lieux: lieux() };
  return {
    titre: 'La carte de nos actions', classe: 'vue-carte',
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
const champ = (nom, libelle, { type = 'text', requis = false, aide = '', valeur = '', auto = '' } = {}) => html`<label>${libelle}${requis && html` <b aria-hidden="true">*</b>`}<input name="${nom}" type="${type}" value="${valeur}" ${requis && brut('required')} ${auto && brut(`autocomplete="${auto}"`)} placeholder="${aide}"></label>`;
const zoneTexte = (nom, libelle, aide = '') => html`<label>${libelle}<textarea name="${nom}" rows="4" placeholder="${aide}"></textarea></label>`;
const cases = (nom, titre, liste) => html`<fieldset><legend>${titre}</legend><div class="cases">${liste.map((x) => html`<label><input type="checkbox" name="${nom}" value="${x}"><span>${x}</span></label>`)}</div></fieldset>`;

function aider(sujet, id) {
  const d = donnees();
  if (sujet === 'benevole') {
    const e = id && evenement(id);
    return { titre: 'Devenir bénévole', retour: e ? `#/evenement/${id}` : '#/aider', corps: html`<div class="page etroit"><p class="chapeau">${e ? html`Tu veux aider pour <b>${e.titre}</b>, le ${dateLongue(e.debut).toLowerCase()} à ${e.commune}. Merci !` : 'Chaque coup de main compte. Dis nous comment tu veux aider, le message s’écrit tout seul.'}</p>
      <form class="formulaire" data-envoi="benevole" data-evenement="${e ? id : ''}">${champ('nom', 'Ton prénom et ton nom', { requis: true, auto: 'name', valeur: moi().prenom })}${champ('commune', 'Ta commune', { requis: true, auto: 'address-level2' })}
      ${cases('envies', 'Ce que tu aimerais faire', ['Installer et ranger une fête', 'Accueillir les participants', 'Servir le banquet', 'Planter', 'Animer (art, spectacle vivant)', 'Photo, vidéo, montage', 'Réseaux sociaux', 'Chercher des partenaires'])}
      ${!e && cases('quand', 'Quand es tu disponible ?', ['En semaine', 'Le mercredi', 'Le week end', 'Pendant les vacances scolaires', 'Ponctuellement'])}
      ${zoneTexte('mot', 'Un mot pour l’équipe')}<button class="btn btn--vert btn--gros">Préparer mon message</button></form>
      <p class="note">Une fiche d’engagement existe aussi à remplir sur papier : <a href="/documents/fiche-benevole-jouer-et-planter.pdf" ${externe}>télécharger la fiche bénévole (PDF)</a>.</p></div>` };
  }
  if (sujet === 'artiste') return { titre: 'Jouer avec nous', retour: '#/aider', corps: html`<div class="page etroit"><p class="chapeau">Musiciens, conteurs, théâtres : nos artistes jouent dans la rue et donnent des graines au public.</p>
      <ul class="coches"><li>Jouer sur les marchés, en acoustique, au moins deux fois par semaine.</li><li>Donner au public des sachets de graines à replanter.</li><li>Offrir des moments musicaux gratuits chez les habitants qui le souhaitent.</li><li>Ramasser les déchets dans les lieux visités.</li></ul>
      <p><a href="/documents/charte-des-artistes-jouer-et-planter.pdf" ${externe}>Lire toute la charte des artistes (PDF)</a></p>
      <form class="formulaire" data-envoi="artiste">${champ('nom', 'Ton nom ou celui de ton groupe', { requis: true, valeur: moi().prenom })}${champ('commune', 'D’où viens tu ?', { requis: true })}${champ('art', 'Ton art', { requis: true, aide: 'accordéon, conte, marionnettes…' })}${champ('lien', 'Un lien pour t’écouter ou te voir', { type: 'url', aide: 'https://' })}${zoneTexte('mot', 'Présente toi')}<button class="btn btn--orange btn--gros">Préparer mon message</button></form></div>` };
  if (sujet === 'commune') return { titre: 'Ma commune veut une fête', retour: '#/aider', corps: html`<div class="page etroit"><p class="chapeau">Un banquet gratuit pour tout le village, des graines pour chacun et des arts de rue. Habitant, élu ou association locale : propose ta commune.</p>
      <form class="formulaire" data-envoi="commune">${champ('commune', 'Commune', { requis: true })}${champ('departement', 'Département', { requis: true })}${champ('nom', 'Ton prénom et ton nom', { requis: true, auto: 'name', valeur: moi().prenom })}
      <label>Tu es<select name="role"><option>Habitant de la commune</option><option>Élu ou employé de mairie</option><option>Association locale</option><option>Commerçant</option><option>Autre</option></select></label>${zoneTexte('mot', 'Pourquoi ta commune ?')}<button class="btn btn--orange btn--gros">Préparer ma candidature</button></form></div>` };
  if (sujet === 'besoins') {
    const ouverts = d.besoins.filter((b) => !b.trouve), trouves = d.besoins.filter((b) => b.trouve);
    return { titre: 'On cherche', retour: '#/aider', corps: html`<div class="page etroit"><p class="chapeau">Tout ne s’achète pas. Voici ce qui aiderait l’association en ce moment.</p>
      ${ouverts.length ? html`<ul class="besoins">${ouverts.map((b) => html`<li><p class="sachet__type">${BESOINS[b.type]}${b.commune && `, ${b.commune}`}</p><h2>${b.titre}</h2>${b.texte && html`<p>${b.texte}</p>`}<button type="button" class="btn btn--vert" data-action="repondre-besoin" data-id="${b.id}">Je peux aider</button></li>`)}</ul>`
      : vide('Rien de précis en ce moment', 'Tu as du matériel, du temps ou un camion à prêter ? Dis le nous, ça servira.', html`<button type="button" class="btn btn--vert" data-action="proposer-aide">Proposer mon aide</button>`)}
      ${trouves.length > 0 && html`<h2>Déjà trouvé, merci !</h2><ul class="coches">${trouves.map((b) => html`<li>${b.titre}</li>`)}</ul>`}</div>` };
  }
  return { titre: 'Donner un coup de main', retour: '#/', corps: html`<div class="page etroit"><ul class="liens liens--grands">
    <li><a href="#/aider/benevole">${icone('pousse')}<span><b>Devenir bénévole</b>Fêtes, plantations, photo, communication</span></a></li>
    <li><a href="#/aider/besoins">${icone('gens')}<span><b>On cherche</b>Matériel, transport, coups de main</span></a></li>
    <li><a href="#/aider/commune">${icone('maison')}<span><b>Ma commune veut une fête</b>Propose ton village</span></a></li>
    <li><a href="#/aider/artiste">${icone('note')}<span><b>Jouer avec nous</b>Pour les artistes</span></a></li>
    <li><a href="#/don">${icone('coeur')}<span><b>Faire un don</b>Ponctuel ou chaque mois</span></a></li></ul></div>` };
}

/* ---------- Mon coin ---------- */
export function aArroser(p) { return p.arrosage > 0 && p.etape !== 'recolte' && joursDepuis(p.arroseLe || p.date) >= p.arrosage; }
const COULEURS_PLANTE = ['#fd9a08', '#ff1fa8', '#4fc3f7', '#2b2f9e'];
export const couleurPlante = (p) => COULEURS_PLANTE[[...p.id].reduce((s, c) => s + c.charCodeAt(0), 0) % 4];
const dessinPlante = (p) => {
  const n = etape(p);
  if (n === 0) return brut('<svg class="pot" viewBox="0 26 60 48" aria-hidden="true"><path d="M8 52q22 -12 44 0v14H8z" fill="#5e3517"/><ellipse cx="30" cy="54" rx="5" ry="3.5" fill="#e9c98f"/></svg>');
  const tete = n === 1 ? '' : `<g transform="translate(30 20) scale(.62)">${String(fleur([couleurPlante(p)])).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>`;
  const fruits = n === 3 ? '<circle cx="18" cy="38" r="5" fill="#fd9a08"/><circle cx="43" cy="44" r="5" fill="#fd9a08"/>' : '';
  return brut(`<svg class="pot" viewBox="0 0 60 70" aria-hidden="true"><path d="M30 54V${n === 1 ? 32 : 20}" stroke="#2f6b17" stroke-width="3.5" stroke-linecap="round"/><path d="M30 44q-14 -2 -15 -12q14 0 15 12zM30 40q12 -2 14 -12q-13 0 -14 12z" fill="#4e9b24"/><path d="M8 52q22 -12 44 0v14H8z" fill="#5e3517"/>${tete}${fruits}</svg>`);
};
function mesFleurs(d) {
  const m = moi(), l = [];
  mesEvenements(d).filter((e) => e.reponse === 'viens' && passe(e) && e.statut !== 'annule').forEach((e) => l.push({ nom: e.titre, detail: dateSimple(e.debut), couleurs: [TYPES[e.type]?.couleur || '#fd9a08'], quand: e.debut }));
  m.plantations.forEach((p) => l.push({ nom: p.nom, detail: ETAPES[etape(p)].nom.toLowerCase(), couleurs: [couleurPlante(p)], quand: p.date }));
  m.dons.forEach((x) => l.push({ nom: 'Mon don', detail: dateSimple(x), couleurs: ['#fd9a08', '#fff'], quand: x }));
  return l.sort((a, b) => a.quand.localeCompare(b.quand)).slice(-60);
}
function monCoin() {
  const d = donnees(), m = moi(), fleurs = mesFleurs(d), aVenir = mesEvenements(d).filter((e) => !passe(e));
  return {
    titre: m.prenom ? `Le jardin de ${m.prenom}` : 'Mon jardin', classe: 'vue-moi',
    corps: html`<section class="mon-jardin">${fleurs.length ? jardinHtml(fleurs, { etiquette: 'Mon jardin' }) : html`<div class="jardin jardin--vide"><svg class="colline colline--fond" viewBox="0 0 400 120" preserveAspectRatio="none" aria-hidden="true"><path d="M0 22Q90 2 200 16T400 10V120H0Z"/></svg><svg class="colline colline--devant" viewBox="0 0 400 120" preserveAspectRatio="none" aria-hidden="true"><path d="M0 44Q110 12 240 36T400 26V120H0Z"/></svg><p>Une fête, une plantation, un don : chaque souvenir fait pousser une fleur ici.</p></div>`}</section>
<div class="page">
  <section><div class="bloc__titre"><h2>Mes plantations</h2><button type="button" class="btn btn--petit btn--vert" data-action="planter">${icone('plus')} Ajouter</button></div>
  ${m.plantations.length ? html`<ul class="plantations">${[...m.plantations].sort((a, b) => aArroser(b) - aArroser(a) || b.date.localeCompare(a.date)).map((p) => html`<li>${dessinPlante(p)}<div><h3>${p.nom}</h3><p>${ETAPES[etape(p)].nom}, planté ${joursDepuis(p.date) <= 0 ? 'aujourd’hui' : `il y a ${pluriel(joursDepuis(p.date), 'jour', 'jours')}`}${p.lieu && `, ${p.lieu}`}</p>${p.note && html`<p class="plantation__note">${p.note}</p>`}
    <div class="boutons">${aArroser(p) && html`<button type="button" class="btn btn--petit btn--bleu" data-action="arroser" data-id="${p.id}">${icone('goutte')} J’ai arrosé</button>`}${ETAPES[etape(p)].suite && html`<button type="button" class="btn btn--petit btn--clair" data-action="grandir" data-id="${p.id}">${ETAPES[etape(p)].suite}</button>`}<button type="button" class="rond" data-action="planter" data-id="${p.id}" aria-label="Modifier ${p.nom}">${icone('crayon')}</button></div></div></li>`)}</ul>`
    : html`<p>Tu as reçu un sachet de graines ? Note ce que tu sèmes, suis la pousse et garde le rappel d’arrosage.</p>`}</section>
  <section><div class="bloc__titre"><h2>Mes événements</h2>${mesEvenements(d).length > 0 && html`<a href="#/agenda/miens">Tout voir</a>`}</div>${aVenir.length ? html`<div class="sachets">${aVenir.slice(0, 3).map((e) => sachet(e, { mien: true }))}</div>` : html`<p>Aucun événement prévu. <a href="#/agenda">Regarde l’agenda</a>.</p>`}</section>
  <section><h2>Rester au courant</h2><ul class="liens">
    <li data-installer hidden><button type="button" data-action="installer">${icone('telephone')}<span><b>Installer l’appli</b>Sur ton écran d’accueil, même sans connexion</span></button></li>
    <li data-alertes hidden><button type="button" data-action="alertes">${icone('cloche')}<span><b>Alertes sur ce téléphone</b><span data-alertes-etat>Une notification quand il y a du nouveau</span></span></button></li>
    <li><button type="button" data-action="abonner-agenda">${icone('agenda')}<span><b>Recevoir l’agenda</b>Dans le calendrier de ton téléphone</span></button></li>
    <li><a href="${WHATSAPP}" ${externe}>${icone('message')}<span><b>Chaîne WhatsApp</b>Les actions en direct</span></a></li>
    <li><a href="#/actus">${icone('email')}<span><b>Nouvelles et newsletter</b>Lire ou recevoir par email</span></a></li></ul></section>
  <section><h2>Réglages</h2><form class="formulaire formulaire--court" data-envoi="prenom">${champ('prenom', 'Mon prénom', { valeur: m.prenom, auto: 'given-name' })}<button class="btn btn--clair">Enregistrer</button></form>
    <ul class="liens"><li><a href="#/asso">${icone('etoile')}<span><b>L’association</b>Valeurs, questions, documents, contact</span></a></li><li><a href="#/equipe">${icone('cadenas')}<span><b>Espace équipe</b>Publier sur le site et l’appli</span></a></li></ul>
    <p class="note">Ton prénom, tes événements, tes plantations et tes dons notés ici restent sur ce téléphone. L’association ne les voit pas. <button type="button" class="lien" data-action="effacer">Tout effacer</button></p></section>
</div>`,
    apres: (el) => (fleurs.length ? animerJardin($('.jardin', el), fleurs) : undefined),
  };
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
  <h2>Nos engagements</h2><ol class="engagements"><li>Priorité aux zones isolées ou aux forêts brûlées.</li><li>Cultiver la paix comme premier moteur de changement.</li><li>N’avoir aucun but lucratif ou personnel.</li><li>Planter ou semer des plantes respectueuses de l’environnement.</li></ol>
  <h2>Questions fréquentes</h2><div class="questions">${QUESTIONS.map(([q, r]) => html`<details><summary>${q}${icone('plus')}</summary><p>${r}</p></details>`)}</div>
  <h2>Documents</h2><ul class="liens">${DOCUMENTS.map(([f, n]) => html`<li><a href="/documents/${f}-jouer-et-planter.pdf" ${externe}>${icone('document')}<span><b>${n}</b>PDF</span></a></li>`)}</ul>
  <h2>Contact</h2><ul class="liens"><li><a href="mailto:${EMAIL}">${icone('email')}<span><b>Écrire à l’association</b>${EMAIL}</span></a></li><li><a href="${WHATSAPP}" ${externe}>${icone('message')}<span><b>Chaîne WhatsApp</b>Suivre les actions</span></a></li><li><a href="/">${icone('fleche')}<span><b>Le site</b>joueretplanter.com</span></a></li></ul>
  <p class="boutons"><button type="button" class="btn btn--clair" data-action="partager-appli">${icone('partage')} Partager l’appli</button></p></div>`,
});

export const VUES = { '': accueil, agenda, evenement: ficheEvenement, actus, actu: ficheActu, don, carte, aider, moi: monCoin, asso };
export const adressePartage = (x) => (x.lien && x.lien.startsWith('/') ? SITE + x.lien : `${SITE}/partage/${x.id}/`);
export { AGENDA_ICS };
