# Phase 8.5.5 — Import des relevés et suggestions de rapprochement

## Objectif
Accélérer la saisie des relevés bancaires réels tout en conservant une validation humaine et une séparation stricte entre relevé externe et comptabilité SOATY.

## Import CSV / OFX
- Formats acceptés : CSV (séparateur virgule, point-virgule ou tabulation) et OFX contenant des blocs `STMTTRN`.
- Le CSV doit fournir une date, une description et un montant, ou des colonnes débit/crédit. Les alias courants en français et anglais sont reconnus.
- Les lignes sont analysées dans le navigateur et présentées en aperçu avant confirmation.
- Limites : 2 Mo par fichier et 1 000 lignes par import.
- Le serveur revalide les lignes, leur date par rapport à la période du relevé et les doublons avant insertion transactionnelle.
- Les doublons sont contrôlés par référence bancaire lorsqu'elle existe, sinon par description, date, sens et montant.
- L'import et son nombre de lignes sont inscrits dans le journal d'audit.

## Suggestions de rapprochement
- Pour les lignes non rapprochées, l'API recherche des écritures du même compte et de la même période : ajustements, transferts, affectations de dons et paiements de dépenses.
- Une suggestion exige le même montant et le même sens, et une date distante d'au plus trois jours.
- La référence identique augmente le score de classement. Les suggestions restent indicatives ; elles ne modifient aucun enregistrement.
- L'utilisateur doit sélectionner une suggestion puis confirmer le rapprochement. L'API de rapprochement existante revérifie compte, montant, sens, période et unicité dans une transaction sérialisable.

## Garanties comptables
- Importer une ligne ne crée ni don, ni dépense, ni transfert, ni ajustement.
- Une suggestion ne rapproche pas automatiquement une ligne.
- Aucune écriture comptable n'est créée ou modifiée automatiquement.
- La clôture conserve les contrôles de la phase 8.5.4 : toutes les lignes rapprochées et solde final exact.
- Les devises HTG et USD restent séparées.

## Limites connues
- Les formats CSV bancaires très spécifiques peuvent nécessiter une adaptation des alias de colonnes.
- Les relevés PDF, XLS/XLSX et les connexions bancaires directes ne sont pas pris en charge.
- Le moteur de suggestions utilise des règles déterministes ; il ne garantit pas qu'une suggestion est la bonne écriture.
- Les frais ou écarts bancaires doivent toujours être enregistrés explicitement dans SOATY avant leur rapprochement.
