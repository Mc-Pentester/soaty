# Phase 8.5.3 — Affectations de dons et paiements de dépenses

## Principe comptable

Cette phase relie les opérations financières déjà validées à un compte réel de trésorerie, sans recréer de revenu ni de dépense.

- Une affectation de don est autorisée uniquement si le don est `VALIDATED` et possède une date de validation.
- Un don peut être réparti entre plusieurs comptes ou plusieurs mouvements ; le cumul affecté ne peut jamais dépasser le montant du don.
- Un paiement est autorisé uniquement pour une dépense dont l'approbation est `APPROVED`.
- Les paiements partiels sont autorisés ; le cumul payé ne peut jamais dépasser le montant approuvé de la dépense.
- Le compte doit être actif et utiliser la même devise que l'opération.
- Un paiement de dépense exige un solde suffisant. Les affectations de dons augmentent le solde ; les paiements le diminuent.
- Les écritures sont immuables, horodatées, motivées et accompagnées d'un événement d'audit dans la même transaction sérialisable.

## Effet sur les soldes

Le solde est calculé à partir du solde d'ouverture, des ajustements, des transferts entrants/sortants, des affectations de dons et des paiements de dépenses. Toutes les opérations utilisent des montants entiers en centimes. HTG et USD restent séparés ; aucune conversion n'est faite.

Les routes de transfert et d'ajustement utilisent également le solde complet afin qu'une sortie ultérieure ne puisse ignorer les affectations et paiements enregistrés.

## Séparation des registres

- L'affectation d'un don ne change ni son statut ni les rapports de revenus.
- Le paiement d'une dépense ne modifie ni son approbation ni les rapports de dépenses approuvées.
- Les transferts internes restent neutres sur les revenus et dépenses.
- Aucun mouvement historique n'est généré automatiquement : les équipes saisissent uniquement les opérations réelles, avec leur date et leur motif.

## Routes

- `GET/POST /api/internal/treasury/donation-allocations`
- `GET/POST /api/internal/treasury/expense-payments`

Les lectures exigent `treasury:read`; les écritures exigent `treasury:manage` (ADMIN et TREASURER). Les contrôles de cumul et de solde sont recalculés côté serveur dans une transaction sérialisable. L'interface signale que ses estimations de reste sont basées sur les 100 derniers mouvements chargés ; le serveur contrôle le cumul complet.

## Mise en production

La migration `20261211110000_treasury_postings` crée les tables d'affectation et de paiement. Après déploiement, appliquer les migrations Prisma avant d'utiliser les nouvelles fonctions. Aucun compte ni solde fictif n'est créé.
