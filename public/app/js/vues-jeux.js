// Les écrans et les boutons des jeux.
import { $, $$, dateSimple, enDate, fenetre, html, icone, message, nombre, partager, pluriel, reduirePhoto, aujourdhui } from './noyau.js';
import { envoyerJeu, garderParrain, jeux, lireJeux, lirePerso, lotDuMoment, monJeu } from './jeux.js';
import { abonnementActuel, etatAlertes } from './lien.js';
import { changer, moi } from './moi.js';
import { coordonnees, jauge, sachets } from './vues.js';
import { EMAIL, SITE } from './config.js';

const PLUS_MAX = 5;
const reste = (fin) => { const n = Math.round((enDate(fin) - enDate(aujourdhui())) / 864e5); return n <= 0 ? 'Dernier jour' : n === 1 ? 'Plus que 2 jours' : `Encore ${n + 1} jours`; };
const voix = (n) => pluriel(n, 'voix', 'voix');

const regles = html`<ul class="regles">
  <li>Les jeux sont organisés par l’association Jouer et Planter. Ils sont gratuits, sans achat. Un don ne donne jamais de chance en plus.</li>
  <li>Il faut avoir 18 ans ou plus et habiter en France.</li>
  <li>Lot de la semaine : une participation par personne. Chaque ami invité qui joue la même semaine ajoute une chance, cinq au plus. Le tirage au sort est automatique, le lundi matin, parmi les personnes inscrites avant le dimanche à minuit.</li>
  <li>L’équipe contacte la personne qui gagne. Sans réponse, elle peut tirer au sort quelqu’un d’autre.</li>
  <li>Le prénom et la commune des gagnants s’affichent dans l’appli, ainsi que le prénom des personnes qui invitent le plus d’amis.</li>
  <li>Concours photo : tu envoies ta propre photo, avec l’accord des personnes qu’on y reconnaît. Tu acceptes qu’elle s’affiche dans l’appli. L’équipe choisit la photo gagnante en regardant les votes.</li>
  <li>Tes coordonnées servent seulement à te joindre pour le jeu. Elles sont effacées deux mois après. Il reste ton prénom et une empreinte chiffrée qui évite les doublons. Pour tout faire effacer : ${EMAIL}</li></ul>`;
const reglement = html`<details class="plus"><summary>Le règlement${icone('plus')}</summary>${regles}</details>`;
const accord = (texte) => html`<label class="coche"><input type="checkbox" name="accord"> ${texte}</label>${reglement}`;

/* ---------- L'écran Jouer ---------- */
const LES_JEUX = [
  ['Le lot de la semaine', 'Un tirage au sort chaque lundi. Tu joues en dix secondes, c’est gratuit.'],
  ['La chaîne de graines', 'Invite tes amis. Chaque ami qui joue te donne une chance de plus.'],
  ['Village contre village', 'Fais voter tout ton village et prends la tête du classement.'],
  ['Le concours photo', 'Un thème, ta plus belle photo, et tout le monde vote.'],
  ['Les jardins semés', 'Ajoute ton jardin sur la carte et fais pousser le compteur.'],
];
const bientot = () => ({
  titre: 'Jouer', sansTitre: true, corps: html`<section class="ouverture ouverture--don"><div><h1>Joue. Gagne. Sème.</h1><p>Un lot à gagner chaque semaine et des défis entre villages. Les jeux ouvrent bientôt.</p><button type="button" class="btn btn--orange btn--gros" data-action="prevenir">Me prévenir de l’ouverture</button></div>${sachets}</section>
  <div class="page etroit"><ol class="cinq">${LES_JEUX.map(([t, x]) => html`<li><h2>${t}</h2><p>${x}</p></li>`)}</ol></div>`,
});
/** Une chance, un sachet : ceux qui restent à gagner sont pâles. */
const chances = (n) => html`<div class="chances"><p><b>${n}</b> ${n > 1 ? 'chances de gagner' : 'chance de gagner'}</p><div aria-hidden="true">${Array.from({ length: PLUS_MAX + 1 }, (_, i) => html`<img src="/app/img/sachet-ferme.webp" width="601" height="760" alt="" ${i >= n && html`class="pale"`}>`)}</div>
  <p>${n > PLUS_MAX ? 'Tu as toutes les chances possibles. Bravo !' : 'Chaque ami qui joue te donne un sachet de plus.'}</p></div>`;
const jeu = (lien, titre, texte) => html`<li><a href="#/jouer/${lien}"><b>${titre}</b><span>${texte}</span>${icone('fleche')}</a></li>`;

function accueilJeux() {
  const j = jeux(); if (!j.actif) return bientot();
  const s = lotDuMoment(), m = monJeu(), v = j.village, p = j.photo, g = j.jardin, vus = [v, p].map((x) => x.ouvert || x.fini);
  if (!s && !vus[0] && !vus[1] && !g.ouvert && !j.gagnants.length) return bientot();
  const tete = v.classement[0];
  return {
    titre: 'Jouer', sansTitre: true, corps: html`${m.gagne && html`<p class="bandeau bandeau--gagne"><span>Tu as gagné : ${m.gagne.lot}. L’équipe te contacte très vite.</span></p>`}
${s ? html`<section class="affiche affiche--lot"><div class="affiche__texte"><p class="affiche__quand">À gagner cette semaine</p><h1>${s.lot.titre}</h1>${s.lot.detail && html`<p>${s.lot.detail}</p>`}${s.lot.offert && html`<p>Offert par ${s.lot.offert}</p>`}
  ${m.joue ? html`${chances(m.chances)}<button type="button" class="btn btn--foret btn--gros" data-action="inviter">${icone('partage')} Inviter un ami</button>` : html`<button type="button" class="btn btn--foret btn--gros" data-action="jouer">Je joue, c’est gratuit</button>`}
  <p class="affiche__fin">${reste(s.fin)}. Tirage au sort lundi matin.${s.joueurs > 1 && ` ${nombre(s.joueurs)} personnes jouent.`}</p></div></section>`
    : html`<section class="affiche affiche--lot"><div class="affiche__texte"><h1>Le prochain lot arrive</h1><p>Un tirage au sort gratuit, avec un nouveau lot à gagner.</p><button type="button" class="btn btn--foret btn--gros" data-action="prevenir">Me prévenir</button></div></section>`}
<div class="page etroit">
  ${(vus[0] || vus[1] || g.ouvert) && html`<section><h2 class="cache">Les autres jeux</h2><ul class="gestes">
    ${vus[0] && jeu('village', 'Village contre village', v.fini ? 'Le résultat est là' : m.vote ? `Tu votes pour ${m.voteNom}` : tete ? `${tete.nom} est en tête. Et ton village ?` : 'Sois la première voix de ton village')}
    ${vus[1] && jeu('photo', 'Le concours photo', p.fini ? 'Le concours est terminé' : p.theme)}
    ${g.ouvert && jeu('jardin', 'Les jardins semés', m.jardin ? `Ton jardin est sur la carte, à ${m.jardinNom}` : g.total ? `${pluriel(g.total, 'jardin', 'jardins')} sur la carte` : 'Ajoute le tien sur la carte')}</ul></section>`}
  ${j.gagnants.length > 0 && html`<section><h2>Ils ont gagné</h2><ul class="palmares">${j.gagnants.map((x) => html`<li><div><b>${x.nom}${x.commune && `, ${x.commune}`}</b><span>${x.lot}</span></div><small>${dateSimple(x.semaine)}</small></li>`)}</ul></section>`}
  ${j.semeurs.length > 0 && html`<section><h2>La chaîne de graines</h2><p>Les personnes qui ont fait venir le plus de monde.</p><ol class="palmares">${j.semeurs.map((x) => html`<li><div><b>${x.nom}</b></div><span>${pluriel(x.n, 'ami invité', 'amis invités')}</span></li>`)}</ol></section>`}
  ${reglement}</div>`,
  };
}

/* ---------- Village contre village ---------- */
function village() {
  const v = jeux().village, m = monJeu(), max = v.classement[0]?.n || 1;
  return {
    titre: 'Village contre village', corps: html`<section class="aplat aplat--bleu"><p class="aplat__grand">${v.enjeu}</p>${v.fini ? html`<p>Le vote est terminé.${v.classement[0] && html` <b>${v.classement[0].nom}</b> arrive en tête.`}</p>` : html`${m.vote ? html`<p>${icone('coche')} Tu votes pour <b>${m.voteNom}</b>.</p><div class="boutons"><button type="button" class="btn btn--orange" data-action="faire-voter">${icone('partage')} Faire voter mon village</button><button type="button" class="btn btn--trait" data-action="voter">Changer</button></div>` : html`<button type="button" class="btn btn--orange btn--gros" data-action="voter">Voter pour mon village</button>`}<p>Vote ouvert jusqu’au ${dateSimple(v.fin)}.</p>`}</section>
  <div class="page etroit"><section><h2>${v.fini ? 'Le résultat' : 'Le classement'}</h2>${v.classement.length ? html`<ol class="classement">${v.classement.map((x, i) => html`<li ${x.code === m.vote && html`class="mien"`}><b>${i + 1}</b><div><strong>${x.nom}</strong> <small>${x.dep}</small><i style="width:${Math.max(3, Math.round((x.n / max) * 100))}%"></i></div><span>${voix(x.n)}</span></li>`)}</ol>` : html`<p>Aucune voix pour le moment. Commence !</p>`}</section>
  <a class="annonce" href="#/aider/commune"><span>Tu veux aider à préparer une fête chez toi ?</span>${icone('fleche')}</a></div>`,
  };
}

/* ---------- Concours photo ---------- */
function photo() {
  const p = jeux().photo, m = monJeu(), l = [...p.photos].sort((a, b) => (b.id === p.gagnant) - (a.id === p.gagnant));
  return {
    titre: 'Le concours photo', corps: html`<section class="aplat aplat--foret"><p class="aplat__grand">${p.theme}</p>${p.lot && html`<p>À gagner : <b>${p.lot}</b></p>`}
  ${p.fini ? html`<p>Le concours est terminé.</p>` : m.photo ? html`<p>${icone('coche')} ${m.photo.etat === 'ok' ? 'Ta photo est dans le concours.' : 'Ta photo est bien arrivée. L’équipe la regarde avant de l’afficher.'}</p>${m.photo.etat === 'ok' && html`<button type="button" class="btn btn--orange" data-action="partager-photo">${icone('partage')} Demander des votes</button>`}` : html`<button type="button" class="btn btn--orange btn--gros" data-action="envoyer-photo">${icone('photo')} Envoyer ma photo</button>`}${!p.fini && html`<p>Jusqu’au ${dateSimple(p.fin)}.</p>`}</section>
  <div class="page">${l.length ? html`<section><h2>${p.fini ? 'Les photos' : 'Vote pour ta préférée'}</h2><ul class="galerie">${l.map((x) => html`<li ${x.id === p.gagnant && html`class="gagnante"`}><img src="/api/jeux/?photo=${x.id}" alt="Photo de ${x.nom}" loading="lazy" decoding="async"><div><p>${x.id === p.gagnant && html`<b>Photo gagnante</b>`}${x.nom}${x.commune && `, ${x.commune}`}</p><button type="button" class="aime" data-action="aimer" data-id="${x.id}" aria-pressed="${String(x.id === m.coeur)}" aria-label="Voter pour la photo de ${x.nom}, ${voix(x.n)}" ${p.fini && html`disabled`}>${icone('coeur')}${nombre(x.n)}</button></div></li>`)}</ul></section>` : html`<p>Les premières photos arrivent bientôt. Envoie la tienne !</p>`}${reglement}</div>`,
  };
}

/* ---------- Jardins semés ---------- */
function jardin() {
  const g = jeux().jardin, m = monJeu();
  return {
    titre: 'Les jardins semés', classe: 'vue-jardin', corps: html`<section class="aplat aplat--vert"><p class="aplat__grand">${g.total ? `${pluriel(g.total, 'jardin pousse', 'jardins poussent')} avec nos graines` : 'Le premier jardin, c’est peut être le tien'}</p>
  ${g.objectif > 0 && html`<div class="jauge" role="img" aria-label="${nombre(g.total)} jardins sur ${nombre(g.objectif)}"><div class="jauge__piste"><div class="jauge__tige" style="width:${Math.max(2, Math.min(100, Math.round((g.total / g.objectif) * 100)))}%"></div></div><p>Objectif : ${nombre(g.objectif)} jardins</p></div>`}${g.recompense && html`<p>${g.recompense}</p>`}
  ${m.jardin ? html`<p>${icone('coche')} Ton jardin est sur la carte, à <b>${m.jardinNom}</b>.</p><div class="boutons"><button type="button" class="btn btn--orange" data-action="partager-jardin">${icone('partage')} Inviter mes voisins</button><button type="button" class="btn btn--trait" data-action="planter">Changer</button></div>` : html`<button type="button" class="btn btn--orange btn--gros" data-action="planter">J’ai semé vos graines</button>`}</section>
  <div class="page"><div class="plan" id="plan" role="region" aria-label="Carte des jardins"></div>${g.lieux.length > 0 && html`<ul class="puces-villes">${g.lieux.slice(0, 40).map((x) => html`<li>${x.nom}${x.n > 1 && html` <b>${x.n}</b>`}</li>`)}</ul>`}<p class="note">Seul le nom du village est affiché, jamais ton adresse.</p></div>`,
    apres: (el) => { let fin = () => {}, parti = false; import('./carte.js').then((c) => { if (!parti) fin = c.carteJardins($('#plan', el), g.lieux); }); return () => { parti = true; fin(); }; },
  };
}

const SOUS = { village: [village, (j) => j.village.ouvert || j.village.fini], photo: [photo, (j) => j.photo.ouvert || j.photo.fini], jardin: [jardin, (j) => j.jardin.ouvert] };
let relu = 0;
export function jouer(sous, code) {
  if (sous === 'avec') garderParrain(code);
  const j = jeux(), [f, ouvert] = Object.hasOwn(SOUS, sous || '') ? SOUS[sous] : [];
  const vue = f && j.actif && ouvert(j) ? { retour: '#/jouer', ...f() } : accueilJeux(), apres = vue.apres;
  return {
    ...vue, apres(el) {
      const fin = apres?.(el);
      // À l'ouverture de l'écran, puis au plus toutes les 20 secondes : cette vue se redessine à chaque nouveauté.
      if (Date.now() - relu > 20000) { relu = Date.now(); lireJeux().then(lirePerso); }
      return fin;
    },
  };
}

/* ---------- Boutons ---------- */
/** Branche un formulaire de fenêtre : vérifie, envoie, affiche l'erreur sans rien perdre. */
function envoi(d, champs, faire) {
  const form = $('form', d), b = $('button:not([type])', form), retour = $('.retour', form);
  form.addEventListener('submit', async (x) => {
    x.preventDefault(); retour.textContent = '';
    const manque = $$('[required]', form).find((y) => !y.value.trim());
    if (manque) { retour.textContent = `Il manque « ${manque.closest('label').firstChild.textContent.trim()} ».`; manque.focus(); return; }
    if (form.elements.accord && !form.elements.accord.checked) { retour.textContent = 'Coche la case pour accepter le règlement.'; form.elements.accord.focus(); return; }
    b.disabled = true;
    try { await faire(Object.fromEntries(champs.map((n) => [n, form.elements[n].value.trim()]))); } catch (e) { retour.textContent = e.message; b.disabled = false; }
  });
}
const retenir = (v) => changer((m) => { m.nom = v.nom; m.contact = v.contact; if (v.commune) m.commune = v.commune; }, { silencieux: true });
const champCommune = () => html`<label>Ta commune <small>facultatif</small><input name="commune" maxlength="100" autocomplete="address-level2" value="${moi().commune}"></label>`;
const FIN_FORMULAIRE = html`<p class="retour retour--erreur" role="alert"></p>`;
const inviter = () => { const s = lotDuMoment(); partager({ titre: 'Joue avec moi', texte: `${s ? `À gagner cette semaine : ${s.lot.titre}.` : 'Un lot à gagner chaque semaine.'} C’est gratuit, avec l’association Jouer et Planter.`, url: `${SITE}/app/#/jouer/avec/${monJeu().code}` }); };

/** Choisir une commune officielle dans la liste, puis l'envoyer. */
function choisirCommune(titre, phrase, action, dit) {
  fenetre(titre, html`<p>${phrase}</p><div class="choix-commune"><label for="quelle-commune" class="cache">Nom de la commune</label><input id="quelle-commune" type="search" autocomplete="off" placeholder="Écris le nom de ta commune"><p class="retour retour--erreur" role="alert"></p><ul class="liens"></ul></div>`, {
    apres(d) {
      const champ = $('input', d), l = $('ul', d), retour = $('.retour', d); let tour = 0, minuterie;
      const chercher = async () => {
        const q = champ.value.trim(), t = ++tour; retour.textContent = ''; if (q.length < 2) { l.innerHTML = ''; return; }
        try {
          const r = await fetch(`https://geo.api.gouv.fr/communes?nom=${encodeURIComponent(q.replace(/’/g, "'"))}&fields=nom,code,departement&boost=population&limit=7`), c = await r.json(); if (t !== tour) return;
          const propre = (x) => String(x || '').replace(/-/g, ' ').replace(/'/g, '’');
          l.innerHTML = html`${c.map((x) => html`<li><button type="button" data-code="${x.code}"><span><b>${propre(x.nom)}</b>${propre(x.departement?.nom)}</span>${icone('fleche')}</button></li>`)}`;
          if (!c.length) retour.textContent = 'Aucune commune trouvée. Vérifie l’orthographe.';
        } catch { if (t === tour) retour.textContent = 'La liste des communes ne répond pas. Vérifie ta connexion.'; }
      };
      champ.addEventListener('input', () => { clearTimeout(minuterie); minuterie = setTimeout(chercher, 250); });
      l.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-code]'); if (!b) return; $$('button', l).forEach((x) => { x.disabled = true; });
        try { await envoyerJeu(action, { code: b.dataset.code }); d.close(); message(dit($('b', b).textContent)); } catch (err) { retour.textContent = err.message; $$('button', l).forEach((x) => { x.disabled = false; }); }
      });
      champ.focus();
    },
  });
}

export const ACTIONS_JEUX = {
  inviter,
  jouer() {
    const s = lotDuMoment(); if (!s) return;
    fenetre('Je joue', html`<p class="rappel"><b>${s.lot.titre}</b><br>Tirage au sort lundi matin</p><form class="formulaire" novalidate>${coordonnees({ nom: 'Ton prénom' })}${champCommune()}${accord('J’ai 18 ans ou plus et j’accepte le règlement')}${FIN_FORMULAIRE}<button class="btn btn--vert btn--gros">Je participe</button><p class="note">Ton contact sert seulement à te joindre si tu gagnes.</p></form>`, {
      apres: (d) => envoi(d, ['nom', 'contact', 'commune'], async (v) => {
        const a = moi().alertes ? await abonnementActuel().catch(() => null) : null;
        await envoyerJeu('jouer', { ...v, accord: true, parrain: moi().parrain, endpoint: a?.endpoint }); retenir(v); d.close();
        const alertes = await etatAlertes();
        fenetre('Tu joues !', html`<p>Rendez vous lundi matin pour le tirage au sort. Invite tes amis : chaque ami qui joue te donne une chance de plus.</p><div class="pile"><button type="button" class="btn btn--vert btn--gros" data-action="inviter">${icone('partage')} Inviter un ami</button>${alertes === 'possible' && html`<button type="button" class="btn btn--clair" data-action="alertes">${icone('cloche')} Me prévenir si je gagne</button>`}</div>`);
      }),
    });
  },
  voter: () => choisirCommune('Mon village', 'Une voix par personne. Tu peux changer d’avis jusqu’à la fin.', 'voter', (n) => `Ta voix va à ${n}.`),
  planter: () => choisirCommune('Où est ton jardin ?', 'Un balcon ou un pot, ça compte aussi. Seul le nom de la commune s’affiche.', 'planter', (n) => `Ton jardin est sur la carte, à ${n}.`),
  'faire-voter': () => partager({ titre: 'Vote pour notre village', texte: `Vote pour ${monJeu().voteNom} avec Jouer et Planter ! ${jeux().village.enjeu}`, url: `${SITE}/app/#/jouer/village` }),
  'partager-jardin': () => partager({ titre: 'Les jardins semés', texte: 'J’ai semé les graines de Jouer et Planter. Ajoute ton jardin sur la carte !', url: `${SITE}/app/#/jouer/jardin` }),
  'partager-photo': () => partager({ titre: 'Vote pour ma photo', texte: `Vote pour ma photo dans le concours de Jouer et Planter : ${jeux().photo.theme}`, url: `${SITE}/app/#/jouer/photo` }),
  async aimer({ id }, b) { if (monJeu().coeur === id) return message('Tu votes déjà pour cette photo.'); b.disabled = true; try { await envoyerJeu('aimer', { id }); message('Ta voix est comptée.'); } catch (e) { message(e.message); b.disabled = false; } },
  'envoyer-photo'() {
    fenetre('Ma photo', html`<p class="rappel"><b>${jeux().photo.theme}</b></p><form class="formulaire" novalidate><div class="champ-photo"><div class="champ-photo__vue"></div><label class="btn btn--clair">${icone('photo')} Choisir une photo<input type="file" accept="image/*" class="cache"></label></div>${coordonnees({ nom: 'Ton prénom' })}${champCommune()}${accord('J’ai 18 ans ou plus, c’est ma photo, les personnes visibles sont d’accord et j’accepte le règlement')}${FIN_FORMULAIRE}<button class="btn btn--vert btn--gros">Envoyer ma photo</button></form>`, {
      apres(d) {
        let image = null;
        $('[type=file]', d).addEventListener('change', async (e) => {
          const f = e.target.files[0]; e.target.value = ''; if (!f) return;
          try { image = await reduirePhoto(f, [[1200, 0.8], [1080, 0.7], [900, 0.6], [720, 0.5]], 640000); $('.champ-photo__vue', d).innerHTML = html`<img src="${image}" alt="Aperçu de ta photo">`; $('.retour', d).textContent = ''; } catch (err) { $('.retour', d).textContent = err.message; }
        });
        envoi(d, ['nom', 'contact', 'commune'], async (v) => { if (!image) throw new Error('Choisis d’abord une photo.'); await envoyerJeu('photo', { ...v, accord: true, photo: image.split(',')[1] }); retenir(v); d.close(); message('Ta photo est partie. L’équipe la regarde avant de l’afficher.'); });
      },
    });
  },
};
/** Après « Me prévenir si je gagne » : l'alerte est reliée à la participation. */
export async function relierAlertes() { if (monJeu().joue) { const a = await abonnementActuel().catch(() => null); if (a) await envoyerJeu('sonner', { endpoint: a.endpoint }).catch(() => {}); } }
