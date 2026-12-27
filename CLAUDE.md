# Jouer et Planter : site statique (sortie de WordPress)

Site de l'association joueretplanter.com, copié du WordPress.com en ligne pour être hébergé sur **Vercel**.
Newsletter : **Brevo** (remplace Jetpack). Domaine : transfert de WordPress.com vers Vercel.
**Avancement et étapes restantes : `MIGRATION.md`.**

## Fichiers
- `public/` : le site publié, tel quel. Mêmes adresses que WordPress.
  - Médias sous `/wp-content/uploads/…`, pour que les anciens emails gardent leurs images.
  - `assets/js/site.js` gère le menu mobile et l'envoi du formulaire Brevo ; `assets/css/ajouts.css` contient les styles ajoutés.
- `outils/exporter_wordpress.py` : recopie le site WordPress en ligne dans `public/` (le **vide** d'abord).
  Ne marche que tant que WordPress est en ligne ; ensuite, **ne plus le lancer**.
  Les fichiers de `outils/statique/` sont recopiés dans `public/`.
- `outils/comparer.py` : captures pleine page, local contre en ligne, sur ordinateur et téléphone, avec le pourcentage de pixels différents.
- `outils/brevo.py "<action>"` : branche le formulaire newsletter de toutes les pages sur Brevo (enregistré dans `outils/config.json`).
- `vercel.json` : publie `public/` sans compilation, avec les redirections des anciennes adresses WordPress.
- L'ancienne maquette (pages `index`, `actions`…) a été retirée le 09/11/2026 ; elle reste dans le commit `28bec21`.
- Le kit WordPress `../jouer-et-planter-wp/` reste la référence pour le contenu et l'historique (modèle de newsletter, règles).

## Pages ajoutées (09/11/2026) : `python outils/pages.py`
- WordPress n'existe plus derrière joueretplanter.com (DNS chez Vercel) : **ne plus lancer `exporter_wordpress.py`**. `public/` est la source.
- `outils/pages.py` (relançable) crée /jouer/, /planter/, /artistes/, /benevoles/, /carte/ depuis `outils/contenu/*.html`,
  refait le menu partout, ajoute compteurs + photo du sachet de graines (accueil) et documents (/about/), titres/descriptions SEO,
  `sitemap.xml`, `robots.txt`. Chiffres, photo de l'accueil, documents, villes, SEO : `outils/contenu/site.json`.
- Carte des actions (page /carte/, accueil, dons) : `site.json > carte` (catégories colorées + lieux, une ville peut avoir
  plusieurs catégories). Légende : `nom` (`texte`) + badge `etat` (« fêtes » rose = « en préparation », sans lieu encore) ;
  toutes les catégories s'affichent, même sans lieu.
- /nos-actions/ (13/11) : chiffres, description des actions et carte injectés après le bandeau par `pages.py`
  (`site.json > actions`).
- 06/12/2026 (demande de l'utilisateur) : plus aucun challenge sur le site. Page /challenges/, articles challenges, archives
  WordPress (tag, category, author) et affiches de lapin supprimés, anciennes adresses redirigées vers l'accueil (`vercel.json`).
  **Exception : les points bleus « Nos challenges » restent sur toutes les cartes.** Le bloc Planter « challenge associatif »
  a été demandé ensuite, il reste. Script : `outils/retouches/2026-12-06-sans-challenges.py`.
- Newsletters du blog : `public/2026/12/06/…` (sachets de graines, 21 événements d'arts). Celle des artistes contient la carte,
  remise à jour par `pages.py` (`ARTICLES_AVEC_CARTE`).
- /about/ : bandeau WordPress d'origine + `outils/contenu/valeurs.html` + documents. Accueil, /faq/, /faire-un-dons/ et les
  articles ont été retouchés directement dans `public/` (pas de copie ailleurs : faire attention).
- Piège vu le 09/11 : des `\b` / `\1` écrits via heredoc bash dans du Python sont devenus des caractères invisibles
  (\x08, \x01) et ont cassé une page. Écrire le Python avec l'outil Write, pas en heredoc.
- /ma-commune/ (idée « Ma commune veut une fête », 10/11) : candidature par mailto (rien stocké), communes candidates
  dans `site.json > communes` [{nom, departement, texte}]. Pas encore de votes (il faudrait une base, ex. Upstash via Vercel).
- Règles de texte en plus : aucun point-virgule visible (`outils/retouches/points-virgules.py`, relançable).
- Animation de la fleur (accueil + dons) : `outils/contenu/graine.html` + bloc « Page dons » de site.js ; musique Onde
  `outils/musique/jingle_graine.py` → `public/assets/audio/jingle-graine.mp3` (calée : impact 0,7 s, pop 3,3 s).
- Styles et JS : modifier `outils/statique/assets/` puis copier dans `public/assets/`.
- PDF publics dans `public/documents/` (fiche bénévole : numéro de téléphone effacé, à la demande de l'utilisateur ;
  à refaire à chaque nouvelle version, comme le 06/12/2026 avec PyMuPDF `add_redact_annot` + `apply_redactions`).
- Brevo : formulaire branché (`outils/config.json`), expéditeur newsletter@joueretplanter.com (réponses vers le Proton),
  domaine authentifié, modèle « Modèle de newsletter Jouer et Planter » (source `outils/newsletter/modele-newsletter.html`).
- Publier : `git push` sur `main` (dépôt public github.com/KorroAi/jouer-et-planter, branché à Vercel le 10/11/2026 :
  chaque push sur main part en production). Aperçu sans push : `vercel deploy`. Collaborateur : compte GitHub `Joueretplanter`
  (droit d'écriture). Dépôt public : n'y mettre aucun secret ni numéro de téléphone.

## Appli (26/12/2026) : `public/app/`, voir `APPLI.md`
- PWA sans compilation sur /app/, espace équipe qui publie sur le site et dans l'appli (`api/admin.mjs`, un commit par publication).
- **Chiffres, carte, agenda et nouvelles : `public/donnees/app.json`**, seule source. `pages.py` y lit chiffres et carte ;
  les copies dans `site.json` ne servent plus. L'équipe écrit ce fichier en ligne : `git pull` avant de travailler.
- Après tout changement dans `public/app/` : `python3 outils/appli.py`. Tests : `node --test --test-concurrency=1 outils/tests/*.test.mjs`.
- Inscriptions, demandes et alertes : `api/public.mjs`, `api/rappels.mjs`, mémoire Upstash (jamais dans le dépôt, qui est public).
- Jeux (27/12/2026, demande de l'utilisateur) : onglet *Jouer* de l'appli seulement, rien sur le site (la règle « plus de challenge » y reste). Toujours gratuits, jamais liés à un don (sinon tombola : autorisation du maire). Aucune donnée dans le dépôt : tout est dans Upstash.
- L'appli doit rester simple : cinq onglets, un but par écran, formulaires courts (demande de l'utilisateur, 26/12/2026).
- Style de l'appli : aplats orange, bleu et forêt bord à bord, grande typographie Fredoka, listes à filets, vraies photos. Pas de dessins, de personnages, de fleurs ni de cartes pastel. Sachets détourés : `public/app/img/sachet-*.webp`. Fond de carte : `outils/contour_france.py`.
- `brevo.py` met aussi à jour `public/app/js/config.js`. Mot de passe et jeton : uniquement dans Vercel.

## Aperçu local
Avec l'appli et l'espace équipe : `node outils/serveur.mjs`. Site seul :
`python -m http.server 8765 --directory public` puis http://localhost:8765.

## Règles de l'association
- Aucun tiret dans les textes visibles.
- Ne rien inventer (chiffres, faits, contacts).
- Tutoiement dans la newsletter et les boutons, vouvoiement sur les pages de don.
- Couleurs : orange `#fd9a08` (don), vert `#2f6b17` (rejoindre), bleu `#2b2f9e` (newsletter), forêt `#1c3b10` (pied de page).
