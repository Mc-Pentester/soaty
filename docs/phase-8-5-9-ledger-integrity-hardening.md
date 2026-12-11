# Phase 8.5.9 — Fiabilisation du recalcul et des rapprochements

## Objectif
Rendre le diagnostic de cohérence financière plus fiable sans écrire, corriger ou modifier les données métier. Cette phase complète l'audit transversal de la phase 8.5.8.

## Règles de recalcul
- Un ajustement n'entre dans le solde que si son compte existe, son montant est strictement positif et son sens est reconnu.
- Un transfert n'entre dans les soldes que si les deux comptes existent, sont distincts, utilisent la même devise et portent un montant positif.
- Une affectation de don n'entre dans le solde que si le don est validé, que les devises concordent et que le montant est positif.
- Si le total des affectations valides d'un don dépasse son montant, toutes les affectations de ce don sont exclues du recalcul et l'anomalie est signalée.
- Un paiement n'entre dans le solde que si le compte et les devises concordent, que la dépense est approuvée et que le montant est positif.
- Si le total des paiements valides dépasse le montant de la dépense, tous les paiements de cette dépense sont exclus du recalcul et l'anomalie est signalée.
- Les soldes issus du recalcul restent des indicateurs de diagnostic ; aucune écriture n'est modifiée.

## Rapprochements bancaires
- Pour un relevé clôturé, chaque ligne doit avoir un type de rapprochement, un identifiant d'écriture, une date de rapprochement et un responsable.
- Les métadonnées de rapprochement sont soit toutes absentes, soit toutes présentes ; un état partiel est signalé.
- Les lignes bancaires doivent avoir un sens CREDIT/DEBIT et un montant strictement positif.
- Les lignes invalides sont exclues du calcul du solde de clôture et signalées explicitement.
- Chaque relevé est limité à 1 000 lignes bancaires ; une 1 001e ligne détectée rend le rapport incomplet, tronqué et non sain. Seules les 1 000 premières lignes sont auditées.

## API et sécurité
L'endpoint reste `GET /api/internal/treasury/ledger-integrity`, protégé par `treasury:read`, privé, sans cache et en lecture seule. Les champs supplémentaires de rapprochement sont lus explicitement ; aucune mutation Prisma n'est introduite.

## Tests
Les tests unitaires couvrent les exclusions d'écritures invalides, l'exclusion de groupes sur-affectés/surpayés, les métadonnées bancaires partielles et les lignes bancaires invalides. Le test PostgreSQL d'intégration existant continue de vérifier l'absence d'écritures financières ou d'audit.
