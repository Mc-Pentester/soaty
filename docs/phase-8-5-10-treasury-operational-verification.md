# Phase 8.5.10 — Vérification opérationnelle du registre financier

## Objectif
Renforcer la preuve opérationnelle de l'endpoint `GET /api/internal/treasury/ledger-integrity` sur PostgreSQL. Le contrôle demeure strictement en lecture seule et ne corrige aucune donnée métier.

## Couverture d'intégration
Le test PostgreSQL crée des fixtures isolées comprenant un compte de trésorerie, un comptage physique sans écart et un relevé bancaire ouvert avec une ligne valide. Il appelle ensuite l'endpoint et vérifie :
- une réponse HTTP 200 avec les en-têtes privés/no-store et nosniff ;
- un rapport déclaré en lecture seule, complet, non tronqué et sain pour les fixtures cohérentes ;
- la présence effective des comptes, comptages et relevés dans les collections scannées ;
- l'absence de mutation des ajustements, transferts, affectations de dons, paiements de dépenses, comptages, relevés, lignes bancaires et journaux d'audit.

Les fixtures sont supprimées dans le nettoyage du test, y compris les lignes bancaires avant leur relevé parent.

## Sécurité et périmètre
- L'accès reste protégé par `treasury:read`.
- Aucun endpoint métier, schéma Prisma, flux de paiement ou écriture comptable n'est modifié.
- Aucune modification de la page d'accueil SOATY.
- Les limites de scan et la signalisation d'un rapport incomplet définies en phase 8.5.9 sont conservées.

## Validation
Exécuter la CI complète : typecheck, tests, lint, migrations Prisma et build. Le test PostgreSQL s'exécute lorsque `DATABASE_URL` est configurée ; sinon il est explicitement ignoré par Vitest.
