# Phase 8.5.6 — Contrôles physiques de trésorerie

## Objectif
Conserver une preuve périodique du contrôle physique des caisses et des portefeuilles mobiles, en comparant le montant réellement constaté au solde théorique des mouvements SOATY à l'instant du comptage.

## Périmètre
- Les comptes CASH et MOBILE_MONEY peuvent faire l'objet d'un comptage physique.
- Les comptes BANK restent soumis au rapprochement de relevé de la phase 8.5.4/8.5.5.
- Le solde théorique est recalculé côté serveur à la date du comptage : solde d'ouverture, ajustements, transferts entrants/sortants, affectations de dons et paiements de dépenses.
- Les calculs restent en unités monétaires mineures entières (centimes) et chaque compte conserve sa devise HTG ou USD.
- Un comptage est daté, motivé, associé à son auteur et enregistré dans le journal d'audit.
- Les comptages sont immuables et chronologiques par compte ; un nouveau comptage doit être postérieur au précédent.
- L'écart signé est calculé comme « solde compté − solde théorique ».

## Contrôles et garanties
- L'API recalcule le solde à partir des mouvements côté serveur dans une transaction sérialisable ; aucun solde envoyé par le navigateur n'est considéré comme fiable.
- Les dates futures, antérieures à la création du compte ou antérieures/égales au dernier comptage sont rejetées.
- Les comptes inactifs sont refusés.
- Aucun ajustement, don, paiement ou transfert n'est créé ou modifié automatiquement pour corriger un écart.
- Un écart doit être examiné et, si nécessaire, traité par un ajustement explicite et audité.
- Les accès de lecture et d'écriture respectent respectivement `treasury:read` et `treasury:manage`.

## Interface
La page « Contrôles physiques de trésorerie » permet de saisir un comptage et de consulter l'historique avec solde théorique, solde constaté, écart, date, auteur et observations.

## Hors périmètre
Ce contrôle ne remplace pas le rapprochement bancaire, ne prouve pas à lui seul l'existence matérielle des fonds et ne constitue pas une validation à deux personnes.
