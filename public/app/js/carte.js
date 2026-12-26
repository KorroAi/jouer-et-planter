// La carte (Leaflet) : la France dessinée, puis OpenStreetMap quand on s'approche. Les points sont des fleurs aux couleurs des catégories.
import { placerNoms, poserFrance } from './decor.js';
import { $, $$, chargerScript, fleur, html, message, simplifier } from './noyau.js';

export async function chargerLeaflet() {
  if (!$('#css-leaflet')) document.head.append(Object.assign(document.createElement('link'), { id: 'css-leaflet', rel: 'stylesheet', href: '/app/vendor/leaflet.css' }));
  if (!window.L) await chargerScript('/app/vendor/leaflet.js');
  return window.L;
}
const poserFranceQuandPret = (L, c) => c.whenReady(() => poserFrance(L, c));
export function fondDeCarte(L, zone, options = {}) {
  const c = L.map(zone, { scrollWheelZoom: false, zoomControl: false, minZoom: 5, ...options });
  L.control.zoom({ zoomInTitle: 'Zoomer', zoomOutTitle: 'Dézoomer' }).addTo(c);
  c.attributionControl.setPrefix(false);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { minZoom: 10, maxZoom: 18, attribution: 'IGN, INSEE, &copy; contributeurs <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(c);
  poserFranceQuandPret(L, c);
  return c;
}
export const pointFleur = (L, couleurs, taille = 34, nom = '') => L.divIcon({ className: 'point-fleur', html: String(html`${fleur(couleurs)}${nom && html`<span class="nom">${nom}</span>`}`), iconSize: [taille, taille], iconAnchor: [taille / 2, taille / 2], popupAnchor: [0, -taille / 2 + 4] });

const distance = (a, b) => {
  const r = Math.PI / 180, x = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
};

/** Ouvre la carte dans l'écran `el`. Rend une fonction de fermeture. */
export function ouvrirCarte(el, d) {
  const actifs = new Set(Object.keys(d.categories)), champ = $('#ville', el), liste = $('#villes', el), zone = $('#plan', el);
  let carte = null, L = null, marqueurs = new Map(), moiMarqueur = null, ici = null, fini = false, cadre = false;

  const visibles = () => {
    const q = simplifier(champ.value);
    let l = d.lieux.map((x) => ({ ...x, vues: [...new Set(x.cat)].filter((c) => actifs.has(c)) })).filter((x) => x.vues.length && simplifier(x.nom).includes(q));
    if (ici) l = l.map((x) => ({ ...x, km: distance(ici, x) })).sort((a, b) => a.km - b.km);
    else l.sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
    return l;
  };
  function dessiner() {
    const l = visibles();
    liste.innerHTML = l.length ? html`${l.map((x) => html`<li><button type="button" data-lieu="${x.id}">${fleur(x.vues.map((c) => d.categories[c].couleur))}<span>${x.nom}${x.km !== undefined && html`<small>${x.km < 1 ? 'tout près' : `à ${Math.round(x.km)} km`}</small>`}</span></button></li>`)}`
      : html`<li class="villes__rien">Aucun lieu trouvé.</li>`;
    if (!carte) return;
    marqueurs.forEach((m) => m.remove()); marqueurs = new Map();
    for (const x of l) {
      const m = L.marker([x.lat, x.lng], { icon: pointFleur(L, x.vues.map((c) => d.categories[c].couleur), 30, x.nom.replace(/'/g, '’')), title: x.nom, alt: x.nom }).addTo(carte);
      m.bindPopup(String(html`<b>${x.nom}</b>${x.vues.map((c) => html`<br><i style="background:${d.categories[c].couleur}"></i>${d.categories[c].nom} (${d.categories[c].texte})`)}`));
      m._pointNom = () => { const p = carte.latLngToContainerPoint(m.getLatLng()); return { x: p.x, y: p.y }; };
      marqueurs.set(x.id, m);
    }
    if (l.length && !cadre) { carte.fitBounds(l.map((x) => [x.lat, x.lng]), { paddingTopLeft: [66, 38], paddingBottomRight: [30, 38], maxZoom: 11, animate: false }); cadre = true; carte.options.zoomSnap = 1; }
    nommer();
  }
  /** Les noms des villages, quand il y a la place. */
  function nommer() {
    const l = [...marqueurs.values()], w = zone.clientWidth, cotes = placerNoms(l.map((m) => ({ ...m._pointNom(), nom: m.options.title, w })), { taille: 14, rayon: 14, reserves: [[0, 0, 60, 106]] });
    l.forEach((m, i) => { const n = m.getElement()?.querySelector('.nom'); if (n) n.className = `nom ${cotes[i] ? `nom--${cotes[i]}` : ''}`; });
  }

  champ.addEventListener('input', dessiner);
  $$('[data-filtre]', el).forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.filtre;
    // Premier choix : on isole la catégorie. Ensuite, on ajoute ou on retire.
    const possibles = $$('[data-filtre]:not(:disabled)', el).map((x) => x.dataset.filtre);
    if (possibles.every((x) => actifs.has(x))) { actifs.clear(); actifs.add(k); } else if (actifs.has(k)) actifs.delete(k); else actifs.add(k);
    if (!possibles.some((x) => actifs.has(x))) possibles.forEach((x) => actifs.add(x));
    $$('[data-filtre]', el).forEach((x) => x.setAttribute('aria-pressed', String(actifs.has(x.dataset.filtre))));
    dessiner();
  }));
  liste.addEventListener('click', (e) => {
    const b = e.target.closest('[data-lieu]'), m = b && marqueurs.get(b.dataset.lieu);
    if (!m) return;
    carte.setView(m.getLatLng(), 11, { animate: false }); m.openPopup();
    zone.scrollIntoView({ block: 'center' });
  });
  $('#pres', el).addEventListener('click', () => {
    if (!navigator.geolocation) return message('Ton appareil ne donne pas sa position.');
    message('Recherche de ta position…', { duree: 2000 });
    navigator.geolocation.getCurrentPosition((p) => {
      if (fini) return;
      ici = { lat: p.coords.latitude, lng: p.coords.longitude }; champ.value = ''; dessiner();
      if (carte) {
        moiMarqueur?.remove();
        moiMarqueur = L.circleMarker([ici.lat, ici.lng], { radius: 9, color: '#fff', weight: 3, fillColor: '#2b2f9e', fillOpacity: 1 }).addTo(carte).bindPopup('Tu es ici');
        const proches = visibles().slice(0, 3);
        carte.fitBounds([[ici.lat, ici.lng], ...proches.map((x) => [x.lat, x.lng])], { padding: [40, 40], maxZoom: 11 });
      }
    }, () => message('Position introuvable. Vérifie l’autorisation dans les réglages de ton téléphone.'), { timeout: 12000, maximumAge: 300000 });
  });

  dessiner();
  chargerLeaflet().then((l) => { if (fini) return; L = l; carte = fondDeCarte(L, zone, { zoomSnap: 0.25 }); dessiner(); carte.on('moveend', nommer); }).catch(() => { zone.innerHTML = html`<p class="plan__panne">La carte a besoin d’une connexion. La liste des villages reste disponible.</p>`; });
  return () => { fini = true; carte?.remove(); };
}
