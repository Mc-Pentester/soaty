# Provisionnement distant du SUPERADMIN SOATY

Ce workflow est réservé à un environnement **non-production**. Il ne doit jamais recevoir l'URL ni les identifiants de la base de production.

## Configuration GitHub requise

Dans **Settings → Environments**, créer l'environnement nommé exactement `soaty-non-production`.

Avant toute exécution :
- Activer les approbations de déploiement (required reviewers) pour cet environnement.
- Restreindre les branches autorisées à `main` après fusion de cette PR.
- Ajouter la variable d'environnement `SOATY_TARGET_ENVIRONMENT` avec la valeur `non-production`.
- Ajouter les secrets d'environnement suivants :
  - `DATABASE_URL` : URL PostgreSQL de la base non-production.
  - `SUPERADMIN_EMAIL` : adresse du compte initial.
  - `SUPERADMIN_NAME` : nom affiché du compte initial.
  - `SUPERADMIN_PASSWORD` : mot de passe initial aléatoire d'au moins 14 caractères.

Ne jamais placer ces valeurs dans le dépôt, les paramètres de workflow, les commentaires ou les journaux. Le mot de passe doit être communiqué au titulaire par un canal sécurisé et changé après la première connexion si la politique de l'application le permet.

## Exécution

1. Vérifier que la base cible est bien la base distante de test/préproduction et qu'elle dispose d'une sauvegarde récente.
2. Vérifier que les migrations sont compatibles avec cette base.
3. Dans **Actions → Provision initial SOATY superadmin (non-production)**, lancer `Run workflow`.
4. Saisir exactement `CREATE_INITIAL_SUPERADMIN` comme confirmation.
5. Faire approuver l'environnement protégé, puis surveiller le résultat du job.

Le workflow applique les migrations en attente avec `prisma migrate deploy`, puis exécute `npm run superadmin:create`.

## Garanties et limites

- Le script distant ne crée qu'un nouveau compte : il refuse tout email déjà présent et ne promeut pas un ADMIN existant.
- Le script refuse de continuer si un SUPERADMIN existe déjà.
- La création et l'audit sont effectués dans une transaction sérialisable.
- Le mot de passe n'est ni affiché ni écrit dans les journaux.
- Le workflow est manuel, non récurrent et protégé par l'environnement GitHub.
- Le garde-fou `SOATY_TARGET_ENVIRONMENT=non-production` est obligatoire, mais ne remplace pas la vérification humaine de l'URL `DATABASE_URL`.
- Aucun compte n'est créé tant que le workflow n'est pas lancé et approuvé.
- Aucun provisionnement de production n'est prévu par ce workflow.

Après le bootstrap, conserver les secrets selon la politique de sécurité de l'organisation et supprimer le secret de mot de passe initial une fois que le titulaire a confirmé l'accès.
