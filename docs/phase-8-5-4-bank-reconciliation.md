# Phase 8.5.4 — Rapprochement bancaire

## Objectif
Comparer un relevé bancaire réel aux écritures de trésorerie SOATY, sans importer automatiquement des transactions ni modifier les registres comptables.

## Parcours
1. Créer un relevé pour un compte de type BANK, avec période, solde initial et solde final.
2. Ajouter les lignes du relevé (date, sens crédit/débit, montant, description et référence facultative).
3. Rapprocher chaque ligne avec une écriture SOATY existante : ajustement, transfert entrant/sortant, affectation de don ou paiement de dépense.
4. Clôturer uniquement lorsque chaque ligne est rapprochée et que le calcul solde initial + crédits - débits correspond exactement au solde final du relevé.

## Contrôles
- Un seul relevé ouvert ou clôturé par compte et période non chevauchante.
- Seuls les comptes bancaires actifs sont acceptés.
- Le rapprochement vérifie compte, montant exact, sens et période de l'écriture source.
- Une écriture SOATY ne peut être associée qu'à une seule ligne bancaire.
- Les relevés et lignes sont conservés ; aucune suppression ni modification rétroactive.
- Création, ajout, rapprochement et clôture sont audités dans une transaction sérialisable.
- HTG et USD restent séparés ; aucune conversion ou écriture de correction automatique.
- La clôture échoue en présence de lignes non rapprochées ou d'un solde final incohérent.

## Limites
Cette première version saisit les lignes manuellement. L'import CSV/OFX, les suggestions automatiques de correspondance et la gestion des frais bancaires ou écarts restent à une phase ultérieure. Les frais doivent être enregistrés comme écritures SOATY explicites avant rapprochement, jamais inventés par le système.
