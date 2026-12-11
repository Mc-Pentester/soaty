# Phase 8.5.7 — Traitement des écarts de comptage

## Objectif
Assurer la traçabilité de l'analyse et de la clôture de chaque écart constaté lors d'un contrôle physique de caisse ou de portefeuille mobile.

## Parcours
- Tout comptage présentant un écart reste en attente d'une décision.
- Un utilisateur disposant de `treasury:manage` enregistre une explication d'au moins 10 caractères.
- Sans référence d'ajustement, l'écart est clôturé comme expliqué sans mouvement comptable.
- Si un ajustement explicite a été saisi auparavant, l'utilisateur fournit sa référence. Le serveur vérifie qu'elle identifie un seul ajustement du même compte, du bon sens (augmentation si le comptage dépasse le solde théorique, diminution dans le cas inverse), du montant exact et daté à partir du comptage.
- Une résolution est immuable et unique par comptage. Le créateur de la résolution, sa date, l'explication et le lien éventuel à l'ajustement sont conservés dans le journal d'audit.

## Garanties
- La résolution ne crée, ne modifie et ne supprime aucun mouvement de trésorerie.
- Un ajustement doit être enregistré séparément par le parcours de trésorerie existant, avec son propre motif et son audit.
- Une référence ambiguë, un ajustement d'un autre compte, de mauvais sens, de mauvais montant ou antérieur au comptage est rejeté.
- Un comptage sans écart ne peut pas recevoir de résolution d'écart.
- Les contrôles restent limités aux comptes CASH et MOBILE_MONEY ; le rapprochement bancaire n'est pas modifié.
- Les montants HTG et USD restent séparés.

## API
`POST /api/internal/treasury/cash-counts/{countId}/resolution`

Corps : `{ explanation, adjustmentReference? }`. Lecture via `GET /api/internal/treasury/cash-counts`, qui expose la résolution et l'ajustement lié.
