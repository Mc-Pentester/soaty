# Architecture initiale

- `src/app` : interface Next.js App Router.
- `src/i18n` : dictionnaires et types pour le français, le kreyòl ayisyen et l’anglais.
- `src/lib` : règles métier partagées, notamment les montants multi-devises.
- `prisma/schema.prisma` : utilisateurs, donateurs, campagnes, dons, dépenses et journal d’audit.
- `.github/workflows/ci.yml` : contrôles automatiques sur les pull requests.

Les fournisseurs de paiement, l’authentification de production et les déploiements seront intégrés après validation des exigences et des comptes externes. Aucun identifiant ou secret n’est inclus dans le dépôt.
