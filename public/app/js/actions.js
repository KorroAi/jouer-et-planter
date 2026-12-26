// Tout ce que font les boutons ( data-action ) et les formulaires ( data-envoi ).
import { $, aujourdhui, chargerScript, confirmer, copier, dateLongue, fenetre, finDe, heure, html, icone, lieuComplet, message, partager, passe } from './noyau.js';
import { donnees, evenement, actu } from './donnees.js';
import { ETAPES, changer, etape, moi, repondre, reponse, toutEffacer, uid } from './moi.js';
import { accord, note } from './jardin.js';
import { AGENDA_ICS, BREVO, EMAIL, HELLOASSO, SITE, WHATSAPP } from './config.js';
import { adressePartage } from './vues.js';

const garde = (ok) => { if (!ok) message('Ton navigateur refuse d’enregistrer sur ce téléphone (navigation privée ?).'); return ok; };

/** Message prêt à partir : par email, ou à copier si aucun logiciel d'email n'est réglé. */
function ecrire(sujet, corps) {
  fenetre('Ton message est prêt', html`<div class="citation"><b>${sujet}</b>\n\n${corps}</div><p>Il part de ton adresse email vers <b>${EMAIL}</b>. Rien n’est enregistré par l’appli.</p>
  <div class="pile"><a class="btn btn--vert" href="mailto:${EMAIL}?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(corps)}">${icone('email')} Ouvrir mon email</a>
  <button type="button" class="btn btn--clair" data-copie>${icone('copier')} Copier le message</button><button type="button" class="btn btn--clair" data-adresse>${icone('copier')} Copier l’adresse</button></div>`, {
    apres: (d) => { $('[data-copie]', d).onclick = () => copier(`${sujet}\n\n${corps}`); $('[data-adresse]', d).onclick = () => copier(EMAIL); },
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
const installee = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const iOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const montrerInstallation = () => { const li = $('[data-installer]'); if (li) li.hidden = installee(); };

/* ---------- Alertes (téléphones Android avec l'appli installée) ---------- */
async function alertesPossibles() {
  if (!('Notification' in window) || !('serviceWorker' in navigator)) return null;
  const r = await navigator.serviceWorker.getRegistration('/app/');
  return r && 'periodicSync' in r ? r : null;
}
export async function montrerAlertes() {
  const li = $('[data-alertes]'); if (!li) return;
  const r = await alertesPossibles(); if (!r) return;
  li.hidden = false;
  const actif = (await r.periodicSync.getTags().catch(() => [])).includes('nouvelles');
  $('[data-alertes-etat]', li).textContent = actif ? 'Activées. Touche pour arrêter.' : 'Une notification quand il y a du nouveau';
  $('button', li).setAttribute('aria-pressed', String(actif));
}

/* ---------- Fiche de plantation ---------- */
function formulairePlante(p) {
  const v = p || { nom: '', date: aujourdhui(), lieu: '', arrosage: 3, note: '' };
  fenetre(p ? 'Modifier ma plantation' : 'Nouvelle plantation', html`<form class="formulaire" method="dialog"><label>Qu’as tu planté ?<input name="nom" required maxlength="60" value="${v.nom}" placeholder="tomates, tournesols…"></label>
  <label>Quand ?<input name="date" type="date" required max="${aujourdhui()}" value="${v.date}"></label><label>Où ?<input name="lieu" maxlength="60" value="${v.lieu}" placeholder="balcon, potager…"></label>
  <label>Me rappeler d’arroser<select name="arrosage">${[[0, 'Jamais'], [1, 'Tous les jours'], [2, 'Tous les 2 jours'], [3, 'Tous les 3 jours'], [7, 'Toutes les semaines'], [14, 'Toutes les 2 semaines']].map(([n, t]) => html`<option value="${n}" ${n === v.arrosage && html`selected`}>${t}</option>`)}</select></label>
  <label>Notes<textarea name="note" rows="3" maxlength="500">${v.note}</textarea></label><div class="boutons"><button class="btn btn--vert">${p ? 'Enregistrer' : 'Planter'}</button>${p && html`<button type="button" class="btn btn--clair" data-suppr>${icone('poubelle')} Supprimer</button>`}</div></form>`, {
    apres: (d) => {
      $('form', d).addEventListener('submit', (e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.target)), x = { nom: f.nom.trim(), date: f.date, lieu: f.lieu.trim(), arrosage: Number(f.arrosage), note: f.note.trim() };
        if (!x.nom) return;
        d.close();
        if (garde(changer((m) => { if (p) Object.assign(m.plantations.find((y) => y.id === p.id), x); else m.plantations.push({ id: uid(), etape: 'seme', arroseLe: x.date, ...x }); }))) { if (!p) { accord(); message('C’est planté ! Une fleur de plus dans ton jardin.'); } }
      });
      const s = $('[data-suppr]', d);
      if (s) s.onclick = async () => { d.close(); if (await confirmer('Supprimer cette plantation ?', `${p.nom} et ses notes seront effacées de ton téléphone.`, 'Supprimer')) changer((m) => { m.plantations = m.plantations.filter((y) => y.id !== p.id); }); };
    },
  });
}
const plante = (id) => moi().plantations.find((p) => p.id === id);

export const ACTIONS = {
  saut: () => $('#contenu').focus(),
  repondre({ id, statut }) {
    const e = evenement(id), nouveau = reponse(id) === statut ? null : statut;
    if (!e || !garde(repondre(e, nouveau))) return;
    if (nouveau === 'viens') { accord(); message(passe(e) ? 'Un souvenir de plus dans ton jardin !' : 'C’est noté dans tes événements. À bientôt !'); } else message(nouveau ? 'Gardé dans tes événements.' : 'Retiré de tes événements.');
  },
  oublier({ id }) { changer((m) => { delete m.evenements[id]; }); location.hash = '#/agenda/miens'; },
  prevenir({ id }) {
    const e = evenement(id);
    ecrire(`Je viens : ${e.titre}`, `Bonjour,\n\nJe viens à « ${e.titre} », le ${dateLongue(e.debut).toLowerCase()} à ${e.commune}.\nNous serons : \n\n${moi().prenom || ''}`.trim());
  },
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
  'jai-donne'() { if (garde(changer((m) => { m.dons.push(aujourdhui()); }))) { accord(); message('Merci ! Votre fleur est plantée.', { action: () => { location.hash = '#/moi'; }, libelle: 'La voir' }); } },
  planter: ({ id }) => formulairePlante(id && plante(id)),
  arroser({ id }) { changer((m) => { m.plantations.find((p) => p.id === id).arroseLe = aujourdhui(); }); note(6); note(4, 0.12); message('Glou glou, merci !'); },
  grandir({ id }) { const n = Math.min(ETAPES.length - 1, etape(plante(id)) + 1); changer((m) => { m.plantations.find((p) => p.id === id).etape = ETAPES[n].id; }); accord(); message(n === 3 ? 'Bravo pour la récolte !' : 'Belle pousse !'); },
  'repondre-besoin'({ id }) { const b = donnees().besoins.find((x) => x.id === id); ecrire(`Je peux aider : ${b.titre}`, `Bonjour,\n\nJe peux aider pour « ${b.titre} ».\nCe que je propose : \n\n${moi().prenom || ''}`.trim()); },
  'proposer-aide': () => ecrire('Je propose mon aide', `Bonjour,\n\nVoici ce que je peux prêter, donner ou faire : \n\n${moi().prenom || ''}`.trim()),
  async effacer() { if (await confirmer('Tout effacer ?', 'Tes événements, tes plantations, tes fleurs et ton prénom seront effacés de ce téléphone.', 'Tout effacer')) { toutEffacer(); message('C’est effacé.'); } },
  async installer() {
    if (invite) { const i = invite; invite = null; i.prompt(); return; }
    fenetre('Installer l’appli', iOS() ? html`<ol class="etapes"><li>Ouvre cette page dans Safari.</li><li>Touche le bouton Partager ${icone('partage')} en bas de l’écran.</li><li>Choisis « Sur l’écran d’accueil ».</li></ol>` : html`<ol class="etapes"><li>Ouvre le menu de ton navigateur (les trois points).</li><li>Choisis « Installer l’application » ou « Ajouter à l’écran d’accueil ».</li></ol>`);
  },
  async alertes() {
    const r = await alertesPossibles(); if (!r) return;
    const actif = (await r.periodicSync.getTags()).includes('nouvelles');
    if (actif) { await r.periodicSync.unregister('nouvelles'); message('Alertes arrêtées.'); } else {
      if ((await Notification.requestPermission()) !== 'granted') return message('Les notifications sont bloquées dans les réglages de ton téléphone.');
      try { await r.periodicSync.register('nouvelles', { minInterval: 12 * 3600 * 1000 }); message('Alertes activées. Ton téléphone vérifie de temps en temps s’il y a du nouveau.'); } catch { message('Installe d’abord l’appli sur ton écran d’accueil, puis réessaie.'); }
    }
    montrerAlertes();
  },
};

const lignes = (paires) => paires.filter(([, v]) => v && (!Array.isArray(v) || v.length)).map(([n, v]) => `${n} : ${Array.isArray(v) ? v.join(', ') : v}`).join('\n');
const lire = (f, n) => (f.get(n) || '').trim();

export const ENVOIS = {
  benevole(form) {
    const f = new FormData(form), e = form.dataset.evenement && evenement(form.dataset.evenement);
    ecrire(e ? `Bénévole pour ${e.titre}` : 'Je veux être bénévole', `Bonjour,\n\n${e ? `Je veux aider pour « ${e.titre} », le ${dateLongue(e.debut).toLowerCase()} à ${e.commune}.` : 'Je veux devenir bénévole.'}\n\n${lignes([['Nom', lire(f, 'nom')], ['Commune', lire(f, 'commune')], ['J’aimerais', f.getAll('envies')], ['Disponible', f.getAll('quand')]])}${lire(f, 'mot') ? `\n\n${lire(f, 'mot')}` : ''}`);
  },
  artiste(form) { const f = new FormData(form); ecrire('Jouer avec Jouer et Planter', `Bonjour,\n\nJ’aimerais jouer avec l’association.\n\n${lignes([['Nom', lire(f, 'nom')], ['Commune', lire(f, 'commune')], ['Mon art', lire(f, 'art')], ['Lien', lire(f, 'lien')]])}${lire(f, 'mot') ? `\n\n${lire(f, 'mot')}` : ''}`); },
  commune(form) { const f = new FormData(form); ecrire(`Ma commune veut une fête : ${lire(f, 'commune')} (${lire(f, 'departement')})`, `${lignes([['Commune', lire(f, 'commune')], ['Département', lire(f, 'departement')], ['Nom', lire(f, 'nom')], ['Je suis', lire(f, 'role')]])}\n\nPourquoi notre commune :\n${lire(f, 'mot')}`.trim()); },
  prenom(form) { if (garde(changer((m) => { m.prenom = lire(new FormData(form), 'prenom').slice(0, 40); }))) message('Enregistré.'); },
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
