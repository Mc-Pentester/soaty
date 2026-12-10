# Phase 8.5.1 — Comptes de trésorerie et soldes contrôlés

## Objectif
Créer un registre interne des caisses, comptes bancaires et portefeuilles mobiles de SOATY, avec soldes d'ouverture et ajustements tracés.

## Fonctionnalités
- Comptes typés : caisse, banque et portefeuille mobile.
- Devise native HTG ou USD, sans conversion ni addition entre devises.
- Solde d'ouverture positif ou nul, fixé à la création.
- Registre d'ajustements d'entrée et de sortie, avec date, motif obligatoire et référence facultative.
- Solde calculé à partir du solde d'ouverture et de l'intégralité du journal d'ajustements; l'interface affiche les 20 ajustements les plus récents.
- Sortie refusée si elle ferait passer le solde sous zéro.
- Création et ajustements réalisés dans une transaction avec entrée de journal d'audit.
- Lecture réservée à `treasury:read`; création et ajustement réservés à `treasury:manage`, accordée aux administrateurs et trésoriers.
- Aucune suppression d'écriture ni modification du solde d'ouverture après création.

## Séparation comptable importante
Ce registre constitue une position de trésorerie contrôlée. Les ajustements n'enregistrent pas de dons, ne valident aucun paiement, ne créent pas de dépenses et ne modifient pas les rapports financiers existants. Il faut éviter d'y ressaisir comme ajustement un don ou une dépense déjà comptabilisé.

Les transferts entre comptes, l'affectation des dons encaissés et des dépenses payées à un compte, puis le rapprochement avec les relevés bancaires seront traités dans les sous-phases suivantes. En conséquence, le solde affiché n'est pas encore un solde bancaire certifié ni une trésorerie consolidée complète.

## Migration et mise en production
Migration : `20261211090000_treasury_accounts`. Déployer avec `prisma migrate deploy`. Les comptes sont vides après migration : créer les comptes et saisir leur solde d'ouverture avec un motif vérifiable. Aucun compte ou solde fictif n'est créé automatiquement.
