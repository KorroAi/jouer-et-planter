# L'appli Jouer et Planter

Adresse : **joueretplanter.com/app/**. Elle s'ouvre dans le navigateur et s'installe comme une appli
(Android : « Installer » ; iPhone : Partager puis « Sur l'écran d'accueil »). Pas de magasin d'applis, pas de compte à créer.

## Activer l'espace équipe (une seule fois, 10 minutes)

Sans ces réglages l'appli s'ouvre, mais personne ne peut publier et les messages partent par email.

**1. Le jeton GitHub**, avec le compte `KorroAi` (propriétaire du dépôt) :
https://github.com/settings/personal-access-tokens/new
- Repository access : *Only select repositories*, puis `jouer-et-planter` seulement.
- Permissions : *Repository permissions*, *Contents* : **Read and write**. Rien d'autre.
- Expiration : un an au plus. Noter la date : après, la publication s'arrête et il faut un nouveau jeton.

**2. Dans Vercel**, projet jouer-et-planter, *Settings*, *Environment Variables*, ajouter :

| Nom | Valeur |
|---|---|
| `JP_GITHUB_TOKEN` | le jeton créé à l'étape 1 |
| `JP_ADMIN_MOT_DE_PASSE` | un mot de passe pour l'équipe, 12 caractères au minimum |

**3. La mémoire** (inscriptions, demandes, alertes) : projet jouer-et-planter, onglet *Storage*, *Create Database*,
**Upstash for Redis**, région en Europe, formule gratuite, puis *Connect* au projet. Vercel ajoute seul `KV_REST_API_URL` et
`KV_REST_API_TOKEN` : rien à copier.

**4.** *Deployments*, dernier déploiement, **Redeploy** (les réglages ne sont lus qu'au déploiement suivant).

**5.** Ouvrir `joueretplanter.com/app/#/equipe`, écrire son prénom et le mot de passe. Puis « Me prévenir ici » pour recevoir une
alerte à chaque inscription et à chaque demande.

Le dépôt est public : ne jamais écrire le jeton ni le mot de passe dans un fichier.
Quelqu'un quitte l'équipe : changer `JP_ADMIN_MOT_DE_PASSE` et redéployer, tout le monde est déconnecté.

## Au quotidien

Dans l'appli : *Mes événements*, puis *Espace équipe*.

- **À suivre** : les demandes (bénévoles, villages, artistes, messages) avec appel, WhatsApp, SMS ou email en un geste, et pour chaque
  événement qui vient, qui aide, qui propose ou cherche une place en voiture.
- **Publier** : arrive **sur le site et dans l'appli** en une minute environ. « Prévenir les téléphones abonnés » envoie l'alerte.

| Je publie | Sur le site | Dans l'appli |
|---|---|---|
| Un événement | « Nos prochains rendez vous » (accueil), carte si c'est une fête | Accueil, agenda, calendriers abonnés |
| Une nouvelle | Accueil | Accueil, nouvelles |
| Un besoin | | Accueil, aider |
| Un passage d'artistes | Carte et compteurs | Carte et compteurs |
| La collecte | Jauge sur la page de don | Jauge, accueil et don |
| Le bandeau | Accueil | Accueil |

- Date ou lieu changé, événement annulé : modifier l'événement (ne pas le supprimer) et garder « Prévenir les personnes inscrites » coché.
- La veille, vers 9 h, un rappel part tout seul aux personnes inscrites qui ont activé les alertes.
- **Le montant de la collecte se met à jour à la main**, d'après HelloAsso.
- Chaque publication est un commit : `git revert` annule une erreur.

## Faire jouer : les cinq jeux

*Espace équipe*, puis *Les jeux*. Ils demandent la mémoire Upstash (étape 3). Tant que rien n'est ouvert, l'onglet *Jouer* annonce « bientôt ».

1. **Le lot de la semaine** : écrire le lot (cinq semaines d'avance possibles). La semaine finit le dimanche à minuit, le tirage au sort se fait
   seul le lundi matin, l'équipe voit le contact de la personne gagnante. « Tirer quelqu'un d'autre » si elle ne répond pas.
2. **La chaîne de graines** : automatique. Chaque ami invité qui joue ajoute une chance, cinq au plus par semaine.
3. **Village contre village** : écrire ce que gagne le premier village et la date de fin, puis ouvrir.
4. **Le concours photo** : thème, lot, date de fin. Aucune photo ne s'affiche avant d'être validée dans *Les photos reçues*.
5. **Les jardins semés** : objectif et récompense, puis ouvrir la carte.

**La loi** : tout doit rester gratuit et sans lien avec un don. Dès qu'il faut payer ou donner pour avoir une chance, c'est une tombola, et il faut
d'abord l'autorisation du maire de la commune du siège (https://www.service-public.gouv.fr/associations/vosdroits/F21565).
**À relire avant d'ouvrir** : le règlement, dans `public/app/js/vues-jeux.js` (18 ans, France, cinq amis au plus, effacement).
Un téléphone peut tricher avec de fausses adresses : vérifier la personne gagnante en la contactant avant d'annoncer le lot.

## Bon à savoir

- **Données personnelles** : inscriptions et demandes sont dans la mémoire Upstash, jamais dans le dépôt public ni sur le site. Seule l'équipe
  connectée les voit. Le public ne voit que le nombre de personnes, et pour les jeux le prénom et la commune des gagnants. Effacement automatique : inscriptions deux mois après
  l'événement, demandes au bout d'un an.
- Alertes : Android et ordinateur directement, iPhone (iOS 16.4 et plus) une fois l'appli installée sur l'écran d'accueil.

## Pour qui modifie le code

- `public/app/` : l'appli, en JavaScript simple, sans compilation. **Après chaque changement : `python3 outils/appli.py`** (sinon les téléphones gardent l'ancienne version).
- `public/donnees/app.json` : seule source des chiffres, de la carte, de l'agenda et des nouvelles, lue par l'appli, par `site.js` et par `outils/pages.py`.
  L'espace équipe l'écrit en ligne : faire `git pull` avant de travailler.
- `api/admin.mjs` : la publication (vérifie, puis écrit un commit par l'API GitHub). Sur un aperçu Vercel, elle publie dans la branche de l'aperçu, jamais sur `main`.
- `api/public.mjs` : inscriptions, demandes et abonnements. `api/rappels.mjs` : rappel de la veille (cron de `vercel.json`). Alertes : `api/_lib/alertes.mjs`,
  dont les clés se créent seules dans la mémoire.
- `api/jeux.mjs` et `api/_lib/jeux.mjs` : les jeux et le tirage au sort. Écrans : `vues-jeux.js` et `equipe-jeux.js`.
- Essayer sur son ordinateur : `node outils/serveur.mjs` puis http://localhost:8765/app/ (mot de passe : jouer et planter). Rien n'est écrit ni envoyé.
- Tests : `node --test --test-concurrency=1 outils/tests/*.test.mjs` (Node 22, Playwright et Chromium).
