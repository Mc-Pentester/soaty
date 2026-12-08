# Gestion des dons

## Saisie et validation
- ADMIN et COLLECTOR peuvent enregistrer un don; TREASURER et ADMIN peuvent le valider.
- PROJECT_MANAGER dispose uniquement de la lecture du registre.
- Toute saisie crée un don en statut PENDING, avec un numéro de reçu provisoire unique.
- La validation est distincte; seuls les dons PENDING peuvent être validés.
- Création et validation sont inscrites dans le journal d'audit dans la même transaction.
- Aucun don n'est supprimé depuis cette fonctionnalité; correction/annulation nécessitera un flux dédié avec motif et audit.

## Montants et devises
- Les montants décimaux sont stockés en unités mineures entières (BIGINT).
- HTG et USD restent séparés. Une campagne affectée doit utiliser la même devise que le don.
- Aucun taux de change implicite, conversion ou cumul multi-devise n'est effectué.

## Canaux
- FIELD, ONLINE, BANK_TRANSFER et MOBILE_MONEY décrivent le canal déclaré.
- La sélection d'un canal ne constitue pas une intégration de paiement. Aucun fournisseur n'est appelé et aucun paiement réel n'est simulé.

## Confidentialité
- Donateur et campagne sont facultatifs pour permettre les dons anonymes et les fonds non affectés.
- Aucune donnée d'enfant bénéficiaire n'est demandée ou affichée dans le registre.
