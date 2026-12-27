// Tout ce que font les boutons ( data-action ) et les formulaires ( data-envoi ).
import { $, $$, chargerScript, confirmer, copier, dateLongue, fenetre, fermerFenetres, finDe, heure, html, icone, lieuComplet, message, partager } from './noyau.js';
import { donnees, evenement, actu } from './donnees.js';
import { changer, garderReponse, moi, monJeton, oublier, reponse, toutEffacer } from './moi.js';
import { activerAlertes, arreterAlertes, assurerLien, direct, envoyer, etatAlertes, iOS, installee, suivreMesEvenements } from './lien.js';
import { AGENDA_ICS, BREVO, EMAIL, HELLOASSO, SITE, WHATSAPP } from './config.js';
import { envoyerJeu, jeux } from './jeux.js';
import { relierAlertes } from './vues-jeux.js';
import { adressePartage, canaux, coordonnees, formulaire } from './vues.js';

/** Secours tant que la réception directe n'est pas activée : un email prêt à partir. */
function ecrire(sujet, corps) {
  fenetre('Ton message est prêt', html`<div class="citation"><b>${sujet}</b>\n\n${corps}</div>
  <div class="pile"><a class="btn btn--vert" href="mailto:${EMAIL}?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(corps)}">${icone('email')} L’envoyer par email</a>
  <button type="button" class="btn btn--clair" data-copie>${icone('copier')} Copier le message</button></div><p class="note">À envoyer à ${EMAIL}</p>`, {
    apres: (d) => { $('[data-copie]', d).onclick = () => copier(`${sujet}\n\n${corps}`); },
  });
}

/* ---------- Grand code à scanner ---------- */
const CODES = {
  don: { nom: 'Don', titre: 'Un don, une graine de bonheur', texte: 'Scannez pour donner sur HelloAsso', url: HELLOASSO },
  appli: { nom: 'Appli', titre: 'Toute l’association dans votre poche', texte: 'Scannez pour ouvrir l’appli', url: `${SITE}/app/` },
  whatsapp: { nom: 'WhatsApp', titre: 'Suivez nos aventures', texte: 'Scannez pour rejoindre la chaîne WhatsApp', url: WHATSAPP },
};
export async function codeQr(url) {
  if (!window.qrcode) await chargerScript('/app/vendor/qrcode.js');
  const q = window.qrcode(0, 'M'); q.addData(url); q.make();
  return q.createSvgTag({ cellSize: 8, margin: 0, scalable: true });
}
export async function stand(choix = 'don', perso) {
  const codes = perso ? { ...CODES, perso } : CODES;
  let verrou = null, dessins;
  try { dessins = Object.fromEntries(await Promise.all(Object.entries(codes).map(async ([k, c]) => [k, await codeQr(c.url)]))); } catch { return message('Le code n’a pas pu se charger. Vérifie ta connexion.'); }
  const veiller = async () => { try { if (document.visibilityState === 'visible') verrou = await navigator.wakeLock?.request('screen'); } catch { /* l'écran s'éteindra tout seul */ } };
  fenetre('Code à scanner', html`<div class="stand"><img src="/app/img/logo.png" width="355" height="238" alt="Jouer et Planter"><p class="stand__titre"></p><div class="stand__code"></div><p class="stand__texte"></p><p class="stand__site">joueretplanter.com</p></div>
  <div class="onglets stand__choix">${Object.entries(codes).map(([k, c]) => html`<button type="button" data-code="${k}">${c.nom}</button>`)}</div><div class="boutons stand__choix"><button type="button" class="btn btn--clair" data-imprimer>${icone('imprimer')} Imprimer l’affiche</button></div>`, {
    classe: 'fenetre--stand',
    apres: (d) => {
      const montrer = (k) => {
        const c = codes[k];
        $('.stand__titre', d).textContent = c.titre; $('.stand__texte', d).textContent = c.texte;
        const z = $('.stand__code', d); z.innerHTML = dessins[k]; $('svg', z).setAttribute('role', 'img'); $('svg', z).setAttribute('aria-label', c.texte);
        d.querySelectorAll('[data-code]').forEach((b) => (b.dataset.code === k ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')));
      };
      d.addEventListener('click', (e) => { const b = e.target.closest('[data-code]'); if (b) montrer(b.dataset.code); if (e.target.closest('[data-imprimer]')) print(); });
      montrer(perso ? 'perso' : choix); veiller(); document.addEventListener('visibilitychange', veiller);
    },
    ferme: () => { document.removeEventListener('visibilitychange', veiller); verrou?.release?.(); },
  });
}

/* ---------- Installation ---------- */
let invite = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); invite = e; montrerInstallation(); });
addEventListener('appinstalled', () => { invite = null; montrerInstallation(); message('L’appli est installée !'); });
export const montrerInstallation = () => { const li = $('[data-installer]'); if (li) li.hidden = installee(); };
const etapes = () => (iOS()
  ? html`<ol class="etapes"><li>Ouvre cette page dans Safari.</li><li>Touche le bouton Partager ${icone('partage')}.</li><li>Choisis « Sur l’écran d’accueil ».</li></ol>`
  : html`<ol class="etapes"><li>Ouvre le menu de ton navigateur (les trois points).</li><li>Choisis « Installer l’application » ou « Ajouter à l’écran d’accueil ».</li></ol>`);

/* ---------- Alertes ---------- */
const DIT = { active: 'Activées : nouvelles dates et rappel la veille', possible: 'Nouvelles dates et rappel la veille', installer: 'Installe d’abord l’appli sur ton iPhone', bloquee: 'Bloquées dans les réglages de ton téléphone' };
export async function montrerAlertes() {
  const e = await etatAlertes();
  $$('[data-alertes]').forEach((li) => {
    li.hidden = e === 'impossible'; $('[data-alertes-etat]', li).textContent = DIT[e] || '';
    $('button', li).setAttribute('aria-pressed', String(e === 'active'));
  });
}

/* ---------- J'y vais ---------- */
const TRAJETS = { seul: 'Je me débrouille', propose: 'Je propose des places', cherche: 'Je cherche une place' };
function formulaireVenir(e) {
  const r = reponse(e.id) || { personnes: 1, aide: false, trajet: 'seul', places: 1 };
  fenetre('J’y vais !', html`<p class="rappel"><b>${e.titre}</b><br>${dateLongue(e.debut)} à ${heure(e.debut)}, ${e.commune}</p><form class="formulaire" novalidate>
  <div class="compteur" role="group" aria-label="Nombre de personnes"><span>On sera combien ?</span><button type="button" class="rond" data-pas="-1" aria-label="Une personne de moins">−</button><output>${r.personnes}</output><button type="button" class="rond" data-pas="1" aria-label="Une personne de plus">${icone('plus')}</button></div>
  <label>Ton prénom<input name="nom" autocomplete="name" maxlength="80" required value="${moi().nom}"></label>
  <label class="coche"><input type="checkbox" name="aide" ${r.aide && html`checked`}> Je peux donner un coup de main sur place</label>
  <label>Pour venir<select name="trajet">${Object.entries(TRAJETS).map(([k, v]) => html`<option value="${k}" ${k === r.trajet && html`selected`}>${v}</option>`)}</select></label>
  <div data-trajet class="deux" hidden><label data-places>Places libres<input name="places" type="number" inputmode="numeric" min="1" max="60" value="${r.places || 1}"></label><label>Départ de<input name="commune" maxlength="100" value="${r.commune || moi().commune}" placeholder="ta commune"></label></div>
  <label data-contact hidden>Ton téléphone ou ton email<input name="contact" autocomplete="email" maxlength="120" value="${moi().contact}"></label>
  <p class="retour retour--erreur" role="alert"></p><button class="btn btn--vert btn--gros">${reponse(e.id) && !reponse(e.id).local ? 'Enregistrer' : 'Je confirme'}</button><p class="note">Seule l’équipe voit ces informations. Elles sont effacées deux mois après l’événement.</p></form>`, {
    apres: (d) => {
      const form = $('form', d), n = $('output', d), c = form.elements, retour = $('.retour', d), b = $('button:not([type])', d);
      let personnes = r.personnes;
      const ajuster = () => {
        n.textContent = personnes; const t = c.trajet.value;
        $('[data-trajet]', d).hidden = t === 'seul'; $('[data-places]', d).hidden = t !== 'propose'; $('[data-contact]', d).hidden = t === 'seul' && !c.aide.checked;
      };
      d.addEventListener('click', (x) => { const p = x.target.closest('[data-pas]'); if (p) { personnes = Math.max(1, Math.min(30, personnes + Number(p.dataset.pas))); ajuster(); } });
      form.addEventListener('change', ajuster); ajuster();
      form.addEventListener('submit', async (x) => {
        x.preventDefault(); retour.textContent = '';
        const v = { nom: c.nom.value.trim(), contact: c.contact.value.trim(), personnes, aide: c.aide.checked, trajet: c.trajet.value, places: Number(c.places.value) || 1, commune: c.commune.value.trim() };
        const manque = !v.nom ? c.nom : v.trajet !== 'seul' && !v.commune ? c.commune : (v.aide || v.trajet !== 'seul') && !v.contact ? c.contact : null;
        if (manque) { retour.textContent = manque === c.contact ? 'Laisse un téléphone ou un email pour que l’équipe te réponde.' : manque === c.nom ? 'Écris ton prénom.' : 'Écris d’où tu pars.'; manque.focus(); return; }
        b.disabled = true;
        try {
          await envoyer({ action: 'inscrire', evenement: e.id, jeton: monJeton(), ...v, contact: v.aide || v.trajet !== 'seul' ? v.contact : '' });
          changer((m) => { m.nom = v.nom; if (v.contact) m.contact = v.contact; if (v.commune) m.commune = v.commune; }, { silencieux: true });
          const premier = !reponse(e.id) || reponse(e.id).local;
          d.close(); garderReponse(e, { personnes: v.personnes, aide: v.aide, trajet: v.trajet, places: v.places, commune: v.commune });
          await suivreMesEvenements(); if (premier) confirmation(e); else message('C’est modifié.');
        } catch (err) { retour.textContent = err.message; b.disabled = false; }
      });
    },
  });
}
async function confirmation(e) {
  const alertes = await etatAlertes();
  fenetre('C’est noté !', html`<p>L’équipe sait que tu viens à <b>${e.titre}</b>.</p><div class="pile">
  ${alertes === 'possible' && html`<button type="button" class="btn btn--vert" data-action="alertes">${icone('cloche')} Me le rappeler la veille</button>`}
  <button type="button" class="btn btn--clair" data-action="calendrier" data-id="${e.id}">${icone('agenda')} Mettre dans mon calendrier</button><button type="button" class="btn btn--clair" data-action="partager-evenement" data-id="${e.id}">${icone('partage')} Inviter des amis</button></div>`);
}

export const ACTIONS = {
  saut: () => $('#contenu').focus(),
  async venir({ id }) {
    const e = evenement(id); if (!e) return;
    if (!(await assurerLien())) { message('Pas de connexion. Réessaie quand tu as du réseau.'); return; }
    if (direct()) return formulaireVenir(e);
    if (reponse(id)) { location.hash = `#/evenement/${id}`; return; }
    if (garderReponse(e, { personnes: 1, aide: false, trajet: 'seul', local: true })) message('C’est noté dans tes événements !'); else message('Ton navigateur refuse d’enregistrer sur ce téléphone (navigation privée ?).');
  },
  async 'ne-plus-venir'({ id }) {
    if (!(await confirmer('Tu ne viens plus ?', direct() ? 'L’équipe verra que ta place est libre.' : 'L’événement sera retiré de ta liste.', 'Je ne viens plus'))) return;
    try { if (!(await assurerLien())) throw new Error('Pas de connexion. Réessaie quand tu as du réseau.'); if (direct()) await envoyer({ action: 'desinscrire', evenement: id, jeton: monJeton() }); oublier(id); await suivreMesEvenements(); message('C’est noté, à une prochaine fois.'); } catch (e) { message(e.message); }
  },
  oublier({ id }) { oublier(id); location.hash = '#/moi'; },
  prevenir() { fenetre('Être prévenu', html`<p>Choisis comment recevoir les nouvelles dates.</p>${canaux()}`, { apres: montrerAlertes }); montrerAlertes(); },
  async alertes(_, b) {
    const e = await etatAlertes(); b.disabled = true;
    try {
      if (e === 'installer') fenetre('Installer l’appli', html`<p>Sur iPhone, les alertes marchent une fois l’appli installée.</p>${etapes()}`);
      else if (e === 'bloquee') message('Autorise les notifications de ce site dans les réglages de ton téléphone.');
      else if (e === 'active') { await arreterAlertes(); message('Alertes arrêtées.'); }
      else if (await activerAlertes()) { await relierAlertes(); if (!b.closest('[data-alertes]')) fermerFenetres(); message('C’est bon, tu seras prévenu.'); } else message('Sans ton accord, ce téléphone ne peut pas recevoir d’alertes.');
    } catch (err) { message(err.constructor === Error ? err.message : 'Les alertes n’ont pas pu s’activer sur ce téléphone.'); }
    b.disabled = false; montrerAlertes();
  },
  newsletter: () => fenetre('Les nouvelles par email', html`<form class="formulaire" data-envoi="newsletter"><label>Ton adresse email<input name="EMAIL" type="email" required autocomplete="email" value="${moi().contact.includes('@') ? moi().contact : ''}"></label><button class="btn btn--vert btn--gros">Je m’inscris</button><p class="retour" role="status"></p><p class="note">Désinscription en un clic.</p></form>`),
  calendrier({ id }) {
    const e = evenement(id), z = (m) => m.replace(/[-:]/g, '') + '00';
    const google = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(e.titre)}&dates=${z(e.debut)}/${z(finDe(e))}&ctz=Europe/Paris&location=${encodeURIComponent(lieuComplet(e))}&details=${encodeURIComponent(adressePartage(e))}`;
    fenetre('Ajouter à mon calendrier', html`<p>Avec un rappel la veille et deux heures avant.</p><div class="pile"><a class="btn btn--vert" href="/partage/${id}/evenement.ics">${icone('telephone')} Calendrier du téléphone</a><a class="btn btn--clair" href="${google}" target="_blank" rel="noopener">${icone('agenda')} Google Agenda</a></div>`);
  },
  'abonner-agenda'() {
    const u = SITE.replace('https:', 'webcal:') + AGENDA_ICS;
    fenetre('Recevoir l’agenda', html`<p>Chaque nouvel événement arrive tout seul dans ton calendrier, avec un rappel. S’il change de date, ton calendrier suit.</p><div class="pile"><a class="btn btn--vert" href="${u}">${icone('telephone')} iPhone, iPad, Mac</a><a class="btn btn--clair" href="https://calendar.google.com/calendar/r?cid=${encodeURIComponent(u)}" target="_blank" rel="noopener">${icone('agenda')} Google Agenda (Android)</a><button type="button" class="btn btn--clair" data-copie>${icone('copier')} Copier l’adresse de l’agenda</button></div><p class="note">Selon le calendrier, la mise à jour prend quelques heures.</p>`, { apres: (d) => { $('[data-copie]', d).onclick = () => copier(SITE + AGENDA_ICS); } });
  },
  'partager-evenement'({ id }) { const e = evenement(id); partager({ titre: e.titre, texte: `${e.titre}\n${dateLongue(e.debut)} à ${heure(e.debut)}, ${lieuComplet(e)}`, url: adressePartage(e) }); },
  'partager-actu'({ id }) { const a = actu(id); partager({ titre: a.titre, texte: `${a.titre}\n${a.resume}`, url: adressePartage(a) }); },
  'partager-don': () => partager({ titre: 'Soutenir Jouer et Planter', texte: 'Je soutiens Jouer et Planter : des fêtes de village gratuites, des graines pour chacun et des plantations. Chaque don devient une graine de bonheur.', url: HELLOASSO }),
  'partager-appli': () => partager({ titre: 'L’appli Jouer et Planter', texte: 'Les fêtes, la carte des villages et les nouvelles de Jouer et Planter sont dans l’appli.', url: `${SITE}/app/` }),
  stand: () => stand(),
  'repondre-besoin'({ id }) { const b = donnees().besoins.find((x) => x.id === id); proposer(b.titre, 'Je peux aider'); },
  'proposer-aide': () => proposer('', 'Prêter ou donner'),
  async effacer() {
    if (!(await confirmer('Effacer mes informations ?', 'Ton nom, tes coordonnées et ta liste d’événements seront effacés de ce téléphone, et tu ne participeras plus aux jeux en cours. Pour annuler une inscription, touche plutôt « Je ne viens plus » sur l’événement.', 'Effacer'))) return;
    if (jeux().actif && moi().jeton) { try { await envoyerJeu('partir'); } catch (e) { message(e.message); return; } }
    toutEffacer(); await suivreMesEvenements(); message('C’est effacé.');
  },
  async installer() { if (invite) { const i = invite; invite = null; i.prompt(); return; } fenetre('Installer l’appli', etapes()); },
};
function proposer(titre, nom) {
  fenetre(nom, html`${titre && html`<p class="rappel"><b>${titre}</b></p>`}${formulaire('besoin', html`${!titre && html`<label>Qu’est ce que tu proposes ?<input name="besoin" required maxlength="200" placeholder="dix tables, un camion…"></label>`}${titre && html`<input type="hidden" name="besoin" value="${titre}">`}${coordonnees()}<label>Un détail <small>facultatif</small><textarea name="mot" rows="2" placeholder="quand, où, combien"></textarea></label>`)}`);
}

const SUJETS = { benevole: 'Je veux être bénévole', commune: 'Une fête dans mon village', artiste: 'Jouer avec vous', besoin: 'Je peux aider', message: 'Un message' };
const LIBELLES = { besoin: 'Pour', nom: 'Nom', contact: 'Me joindre', commune: 'Commune', envies: 'Ce qui me plairait', art: 'Mon art', lien: 'Lien' };
const nomChamp = (x) => x.closest('label').firstChild.textContent.trim();

export const ENVOIS = {
  async demande(form) {
    const f = new FormData(form), type = form.dataset.type, retour = $('.retour', form), b = $('button:not([type])', form), d = {};
    for (const k of new Set(f.keys())) { const v = f.getAll(k).map((x) => x.trim()).filter(Boolean); d[k] = k === 'envies' ? v : v.join(', '); }
    retour.textContent = '';
    const manque = $$('[required]', form).find((x) => !x.value.trim());
    if (manque) { retour.textContent = `Il manque « ${nomChamp(manque)} ».`; manque.focus(); return; }
    b.disabled = true; await assurerLien(); b.disabled = false;
    if (!direct()) return ecrire(SUJETS[type], `Bonjour,\n\n${Object.entries(LIBELLES).filter(([k]) => d[k]?.length).map(([k, n]) => `${n} : ${Array.isArray(d[k]) ? d[k].join(', ') : d[k]}`).join('\n')}${d.mot ? `\n\n${d.mot}` : ''}`);
    b.disabled = true;
    try {
      await envoyer({ action: 'demande', type, ...d });
      changer((m) => { m.nom = d.nom; m.contact = d.contact; if (d.commune) m.commune = d.commune; }, { silencieux: true });
      fermerFenetres();
      if (!form.closest('dialog')) location.hash = '#/aider';
      setTimeout(() => fenetre('C’est envoyé, merci !', html`<p>L’équipe a reçu ton message. Elle te répondra au contact que tu as laissé : <b>${d.contact}</b>.</p><div class="pile"><button type="button" class="btn btn--vert" data-action="prevenir">${icone('cloche')} Être prévenu des prochaines dates</button><button type="button" class="btn btn--clair" data-fermer>Fermer</button></div>`), 60);
    } catch (e) { retour.textContent = e.message; b.disabled = false; }
  },
  async newsletter(form) {
    const retour = $('.retour', form), b = $('button', form), f = new FormData(form);
    f.append('email_address_check', ''); f.append('locale', 'fr'); f.append('html_type', 'simple');
    b.disabled = true; retour.textContent = '';
    try {
      const r = await (await fetch(BREVO + '?isAjax=1', { method: 'POST', body: f })).json();
      if (r && r.success) { form.reset(); retour.textContent = 'Merci ! Ouvre l’email que nous venons de t’envoyer pour confirmer ton inscription.'; } else retour.textContent = 'L’inscription n’a pas fonctionné. Vérifie ton adresse email et réessaie.';
    } catch { retour.textContent = 'Impossible de joindre le service. Vérifie ta connexion et réessaie.'; }
    b.disabled = false;
  },
};
