# Phase 8.5.10 — Vérification opérationnelle du registre financier

## Objectif
Renforcer la preuve opérationnelle de l'endpoint `GET /api/internal/treasury/ledger-integrity` sur PostgreSQL. Le contrôle demeure strictement en lecture seule et ne corrige aucune donnée métier.

## Couverture d'intégration
Le test PostgreSQL crée des fixtures isolées comprenant un compte de trésorerie, un comptage physique sans écart et un relevé bancaire ouvert avec une ligne valide. Il appelle ensuite l'endpoint et vérifie :
- une réponse HTTP 200 avec les en-têtes privés/no-store et nosniff ;
- un rapport déclaré en lecture seule, complet, non tronqué et sain pour les fixtures cohérentes ;
- l'existence préalable des trois fixtures et l'égalité entre les volumes scannés et les volumes PostgreSQL réels pour les comptes, comptages et relevés ; combinée au statut complet, cette égalité garantit que les fixtures ne sont pas exclues par la limite de scan ;
- la demande explicite de la permission `treasury:read` par la route ;
- l'absence de mutation des ajustements, transferts, affectations de dons, paiements de dépenses, comptages, relevés, lignes bancaires et journaux d'audit.

Les fixtures sont supprimées dans le nettoyage du test, y compris les lignes bancaires avant leur relevé parent.

## Sécurité et périmètre
- Le test remplace `requirePermission` par un mock autorisant l'appel : il vérifie que la route demande `treasury:read`, mais ne prétend pas valider l'authentification ni l'application réelle des permissions. Ces comportements relèvent des tests dédiés à l'autorisation.
- Aucun endpoint métier, schéma Prisma, flux de paiement ou écriture comptable n'est modifié.
- Aucune modification de la page d'accueil SOATY.
- Les limites de scan et la signalisation d'un rapport incomplet définies en phase 8.5.9 sont conservées.

## Validation
La CI configure un service PostgreSQL 18 et définit `DATABASE_URL` avant l'application des migrations et l'exécution de `npm test`. Le test s'exécute donc dans cette CI ; il est explicitement ignoré par Vitest uniquement dans les environnements où `DATABASE_URL` n'est pas configurée. La CI complète comprend également typecheck, lint et build.
