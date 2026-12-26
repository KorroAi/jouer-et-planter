# L'appli Jouer et Planter

Adresse : **joueretplanter.com/app/**. Elle s'ouvre dans le navigateur et s'installe comme une appli
(Android : « Installer » ; iPhone : Partager puis « Sur l'écran d'accueil »). Pas de magasin d'applis, pas de compte à créer.

## Activer l'espace équipe (une seule fois, 5 minutes)

Tant que ces deux réglages manquent, l'appli marche pour tout le monde, mais personne ne peut publier.

1. **Créer le jeton GitHub**, avec le compte `KorroAi` (propriétaire du dépôt) :
   https://github.com/settings/personal-access-tokens/new
   - Repository access : *Only select repositories*, puis `jouer-et-planter` seulement.
   - Permissions : *Repository permissions*, *Contents* : **Read and write**. Rien d'autre.
   - Expiration : un an au plus. Noter la date : après, la publication s'arrête et il faut un nouveau jeton.
2. **Dans Vercel**, projet jouer-et-planter, *Settings*, *Environment Variables*, ajouter :

   | Nom | Valeur |
   |---|---|
   | `JP_GITHUB_TOKEN` | le jeton créé à l'étape 1 |
   | `JP_ADMIN_MOT_DE_PASSE` | un mot de passe pour l'équipe, 12 caractères au minimum |

3. *Deployments*, dernier déploiement, **Redeploy** (les réglages ne sont lus qu'au déploiement suivant).
4. Ouvrir `joueretplanter.com/app/#/equipe`, écrire son prénom et le mot de passe.

Le dépôt est public : ne jamais écrire le jeton ni le mot de passe dans un fichier.
Quelqu'un quitte l'équipe : changer `JP_ADMIN_MOT_DE_PASSE` et redéployer, tout le monde est déconnecté.

## Publier

Dans l'appli : *Mon jardin*, puis *Espace équipe*. Tout ce qui est publié arrive **sur le site et dans l'appli**, en une minute environ.

| Je publie | Sur le site | Dans l'appli |
|---|---|---|
| Un événement | « Nos prochains rendez vous » (accueil), carte si c'est une fête | Agenda, accueil, calendriers abonnés, alertes |
| Une nouvelle | Accueil | Nouvelles, alertes |
| Un passage d'artistes | Carte et compteurs | Carte, jardin musical, compteurs |
| Un besoin | | Aider |
| La collecte | Jauge sur la page de don | Jauge, accueil et don |
| L'annonce | Bandeau sur l'accueil | Bandeau sur l'accueil |
| Les chiffres | Compteurs | Compteurs |

- Événement annulé : cocher « annulé » plutôt que supprimer, les gens qui l'ont noté le voient.
- **Le montant de la collecte se met à jour à la main**, d'après HelloAsso.
- Après une publication : partage WhatsApp, texte prêt pour la newsletter, affiche avec code à scanner.
- Chaque publication est un commit : `git revert` annule une erreur.

## Bon à savoir

- Les réponses « J'y vais », les plantations et les souvenirs de dons restent sur le téléphone de la personne. L'association ne les reçoit pas.
- Les formulaires (bénévole, artiste, commune) préparent un message que la personne envoie elle même.
- Alertes : Android avec l'appli installée seulement, à l'heure choisie par le téléphone. Ailleurs, proposer la chaîne WhatsApp, la newsletter ou l'agenda à recevoir dans son calendrier.

## Pour qui modifie le code

- `public/app/` : l'appli, en JavaScript simple, sans compilation. **Après chaque changement : `python3 outils/appli.py`** (sinon les téléphones gardent l'ancienne version).
- `public/donnees/app.json` : seule source des chiffres, de la carte, de l'agenda et des nouvelles, lue par l'appli, par `site.js` et par `outils/pages.py`.
  L'espace équipe l'écrit en ligne : faire `git pull` avant de travailler.
- `api/admin.mjs` : la publication (vérifie, puis écrit un commit par l'API GitHub). Sur un aperçu Vercel, elle publie dans la branche de l'aperçu, jamais sur `main`.
- Essayer sur son ordinateur : `node outils/serveur.mjs` puis http://localhost:8765/app/ (mot de passe : jouer et planter). Rien n'est écrit ni envoyé.
- Tests : `node --test --test-concurrency=1 outils/tests/*.test.mjs` (Node 22, Playwright et Chromium).
