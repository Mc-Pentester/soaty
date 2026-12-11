# Phase 8.5.8 — Contrôle de cohérence du registre financier

## Objectif
Fournir un contrôle transversal, en lecture seule, du registre de trésorerie. Le contrôle ne modifie aucune écriture, aucun statut et aucune donnée métier.

## Contrôles
- Recalcul des soldes à partir du solde d'ouverture, des ajustements, transferts, affectations de dons et paiements de dépenses.
- Détection des transferts entre comptes de devises différentes, des transferts vers soi-même et des montants invalides.
- Contrôle des affectations : don validé, devise identique et total affecté inférieur ou égal au montant du don.
- Contrôle des paiements : dépense approuvée, devise identique et total payé inférieur ou égal au montant de la dépense.
- Contrôle arithmétique des comptages physiques et cohérence des ajustements déjà liés à une résolution.
- Contrôle des relevés bancaires clôturés : toutes les lignes rapprochées et solde de clôture exact.

## API
- `GET /api/internal/treasury/ledger-integrity`
- Permission : `treasury:read`
- Réponse privée, sans cache, avec compteurs, anomalies, date de contrôle et indicateur de troncature.
- Lecture seule ; aucune correction automatique.

## Limites de scan
Chaque collection est limitée à 1 000 enregistrements. Si une collection atteint cette limite, `truncated=true` signale que le résultat ne constitue pas un audit exhaustif.

## Tests
Les tests unitaires couvrent registre sain, solde négatif, transferts invalides, dons sur-affectés, dépenses non approuvées/surpayées, écarts de comptage et relevés bancaires incohérents.
