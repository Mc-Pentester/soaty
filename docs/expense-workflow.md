# Circuit complet des dépenses

## Parcours opérationnel

1. **Demande** — un membre habilité saisit la description, le montant, la devise, la catégorie, la date, le motif et, si applicable, le budget. La création ouvre une demande en attente; elle ne vaut pas approbation.
2. **Justificatifs** — le demandeur ajoute les factures, reçus ou preuves de paiement au stockage privé. Formats acceptés : PDF, JPEG et PNG, 10 Mio maximum. Les fichiers sont contrôlés par signature binaire et restent accessibles uniquement via les routes authentifiées.
3. **Contrôle** — un approbateur consulte le motif initial, les données de la dépense et les justificatifs. L'auteur ne peut pas approuver sa propre demande.
4. **Décision** — l'approbateur peut approuver, rejeter définitivement ou demander des corrections. Une approbation est impossible sans au moins un justificatif.
5. **Correction et nouvelle soumission** — seul le demandeur initial peut modifier une demande pour laquelle des corrections ont été demandées. Il peut corriger les informations, ajuster le budget, ajouter les justificatifs et soumettre à nouveau. La nouvelle soumission revient dans la file d'approbation. Les décisions précédentes restent traçables dans le journal d'audit.
6. **Règlement** — une dépense approuvée peut être réglée depuis la trésorerie, en un ou plusieurs paiements. Le compte doit être actif, dans la même devise et disposer d'un solde suffisant. Les paiements cumulés ne peuvent pas dépasser le montant approuvé.

## États

- `PENDING` : demande soumise, en attente de décision.
- `CHANGES_REQUESTED` : le demandeur doit corriger et resoumettre.
- `APPROVED` : dépense approuvée et éligible au règlement et aux rapports.
- `REJECTED` : demande rejetée et exclue des règlements.

## Contrôles et conservation

- Les décisions et les corrections sont journalisées avec l'acteur, le motif et les valeurs avant/après.
- L'auto-approbation est interdite.
- Les justificatifs sont stockés dans un bucket privé; aucune URL publique n'est acceptée.
- Les justificatifs ne sont pas supprimables depuis l'interface afin de préserver les preuves et la piste d'audit.
- Les anciennes dépenses sont conservées avec leur état d'approbation historique.
- Les migrations `20261216190000_expense_change_request_workflow` et `20261216190100_expense_change_request_constraint` ajoutent l'état de correction et adaptent la contrainte sans réécrire les dépenses existantes.

## Déploiement

Appliquer les migrations avec `npx prisma migrate deploy`, puis générer le client avec `npx prisma generate`. Vérifier les variables du stockage privé documentées dans `docs/phase-8-4-5-secure-expense-documents.md`. Tester une demande complète en HTG puis en USD, un justificatif invalide, une demande de correction, une nouvelle soumission, une approbation par un autre utilisateur et un règlement partiel.
