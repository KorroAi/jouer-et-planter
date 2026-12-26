// Le jardin : chaque fleur est un village (ou un de mes souvenirs), chaque fleur a sa note.
import { $, $$, calme, fleur, html, icone } from './noyau.js';

const GAMME = [261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5];
let ctx = null;

function son() {
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return null;
  ctx ??= new C();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
/** Une note de lame de bois, douce. */
export function note(degre, quand = 0) {
  try {
    const c = son(); if (!c) return;
    const t = c.currentTime + 0.01 + quand, f = GAMME[Math.max(0, Math.min(GAMME.length - 1, degre))];
    for (const [mul, vol, duree] of [[1, 0.22, 0.9], [4, 0.05, 0.16], [2, 0.03, 0.4]]) {
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.value = f * mul;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
      o.connect(g).connect(c.destination); o.start(t); o.stop(t + duree + 0.02);
    }
  } catch { /* pas de son : la fleur danse quand même */ }
}
export const accord = () => [0, 2, 3, 5, 7].forEach((d, i) => note(d, i * 0.09));

export const jardinHtml = (fleurs, { etiquette, legende = '' } = {}) => html`
<div class="jardin" role="group" aria-label="${etiquette}">
  <svg class="colline colline--fond" viewBox="0 0 400 120" preserveAspectRatio="none" aria-hidden="true"><path d="M0 22Q90 2 200 16T400 10V120H0Z"/></svg>
  <svg class="colline colline--devant" viewBox="0 0 400 120" preserveAspectRatio="none" aria-hidden="true"><path d="M0 44Q110 12 240 36T400 26V120H0Z"/></svg>
  <div class="jardin__fleurs">${fleurs.map((f, i) => html`<button type="button" class="plante" data-i="${i}" aria-label="${f.nom}${f.detail ? ', ' + f.detail : ''}">${fleur(f.couleurs, { tige: 60 })}</button>`)}</div>
  <div class="bulle" hidden></div>
  <div class="jardin__pied">${legende && html`<p>${legende}</p>`}${fleurs.length > 2 && html`<button type="button" class="melodie">${icone('note')}<span>Écouter le jardin</span></button>`}</div>
</div>`;

/** Donne vie au jardin. Rend une fonction qui arrête tout. */
export function animerJardin(racine, fleurs) {
  const zone = $('.jardin__fleurs', racine), bulle = $('.bulle', racine), bouton = $('.melodie', racine), boutons = $$('.plante', racine);
  if (!zone || !boutons.length) return () => {};
  // Plus un village est au nord, plus sa note est aiguë.
  const rang = fleurs.map((f, i) => [f.hauteur ?? i, i]).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
  const degre = fleurs.map((_, i) => Math.round((rang.indexOf(i) / Math.max(1, fleurs.length - 1)) * (GAMME.length - 1)));
  let minuteries = [], cache;

  function placer() {
    const l = zone.clientWidth;
    if (!l) return;
    const n = fleurs.length, parRang = Math.max(3, Math.floor(l / 46)), rangs = Math.max(n > 14 ? 3 : n > 5 ? 2 : 1, Math.min(4, Math.ceil(n / parRang)));
    // Ordre d'ouest en est ; les rangs alternent pour que la mélodie traverse tout le jardin.
    boutons.forEach((b, i) => {
      const r = i % rangs, x = n === 1 ? 0.5 : (i + 0.5) / n, alea = ((i * 7919) % 13) / 13;
      const taille = (l < 600 ? 50 : 72) * (1.12 - r * 0.13);
      b.style.cssText = `left:${(3 + x * 94).toFixed(2)}%;bottom:${(r * (l < 600 ? 44 : 38) + alea * 14).toFixed(0)}px;width:${taille.toFixed(0)}px;z-index:${10 - r};--retard:${(-alea * 4).toFixed(2)}s`;
    });
  }
  function jouer(i, sonore = true) {
    const b = boutons[i]; if (!b) return;
    if (sonore) note(degre[i]);
    b.classList.remove('danse'); void b.offsetWidth; b.classList.add('danse');
    bulle.innerHTML = html`<b>${fleurs[i].nom}</b>${fleurs[i].detail && html`<span>${fleurs[i].detail}</span>`}`;
    bulle.hidden = false;
    const z = racine.getBoundingClientRect(), r = b.getBoundingClientRect(), demi = bulle.offsetWidth / 2;
    bulle.style.left = `${Math.max(demi + 8, Math.min(z.width - demi - 8, r.left - z.left + r.width / 2))}px`;
    bulle.style.top = `${r.top - z.top - 6}px`;
    clearTimeout(cache); cache = setTimeout(() => { bulle.hidden = true; }, 2200);
  }
  function arreter() { minuteries.forEach(clearTimeout); minuteries = []; bouton?.classList.remove('joue'); if (bouton) $('span', bouton).textContent = 'Écouter le jardin'; }

  // Toucher, ou glisser le doigt d'une fleur à l'autre
  let dernier = -1, glisse = false;
  // Les tiges se croisent : on cherche la tête de fleur la plus proche du doigt, pas l'élément dessous.
  const sous = (e) => {
    let mieux = -1, d = 34;
    boutons.forEach((b, i) => { const r = b.getBoundingClientRect(), x = Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.width / 2); if (x < d) { d = x; mieux = i; } });
    return mieux;
  };
  zone.addEventListener('pointerdown', (e) => { glisse = true; dernier = sous(e); if (dernier >= 0) { arreter(); jouer(dernier); } });
  zone.addEventListener('pointermove', (e) => { if (!glisse) return; const i = sous(e); if (i >= 0 && i !== dernier) { dernier = i; jouer(i); } });
  const fin = () => { if (glisse && ctx) son(); glisse = false; }; // sur téléphone, le son n'est permis qu'au lever du doigt
  addEventListener('pointerup', fin); addEventListener('pointercancel', fin);
  // Au clavier, un clic arrive sans pointeur (detail vaut 0)
  zone.addEventListener('click', (e) => { const b = e.target.closest('.plante'); if (b && e.detail === 0) jouer(Number(b.dataset.i)); });

  bouton?.addEventListener('click', () => {
    if (minuteries.length) return arreter();
    son(); bouton.classList.add('joue'); $('span', bouton).textContent = 'Arrêter';
    const pas = calme() ? 320 : 210;
    fleurs.forEach((_, i) => minuteries.push(setTimeout(() => jouer(i), i * pas)));
    minuteries.push(setTimeout(arreter, fleurs.length * pas + 300));
  });

  placer();
  const o = new ResizeObserver(placer); o.observe(zone);
  return () => { arreter(); clearTimeout(cache); o.disconnect(); removeEventListener('pointerup', fin); removeEventListener('pointercancel', fin); };
}
