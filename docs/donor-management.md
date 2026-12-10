# Gestion avancée des donateurs

## Fonctionnalités existantes
- Création d'une fiche avec nom obligatoire et courriel/téléphone facultatifs.
- Recherche par nom, courriel ou téléphone et pagination serveur.
- Modification des coordonnées avec journal d'audit avant/après.
- Historique paginé des dons et totaux validés par devise.
- Aucune suppression depuis l'interface : les références de dons et justificatifs sont préservées.

## Indicateurs CRM ajoutés
- Total des dons validés en HTG et en USD, calculé séparément à partir du registre des dons.
- Nombre de dons validés et date du dernier don validé.
- Statut relationnel indicatif : « Nouveau » sans don validé, « Actif » avec un don validé au cours des 365 derniers jours, « À relancer » au-delà de 365 jours.
- Les intentions, paiements en attente, échoués ou annulés ne sont jamais comptabilisés comme dons confirmés.
- Les indicateurs sont calculés côté serveur pour la page consultée et ne sont pas stockés en double dans la base.

## Autorisations
- ADMIN : création, lecture et gestion.
- COLLECTOR : création et lecture pour les opérations terrain.
- TREASURER : lecture.
- PROJECT_MANAGER : accès selon le catalogue de permissions.
- Les API revérifient le compte actif et les permissions côté serveur à chaque requête.

## Confidentialité et règles financières
Ne collecter que les coordonnées nécessaires à la relation avec le donateur. Limiter l'accès aux rôles autorisés et ne jamais exposer ces coordonnées sur les pages publiques. Les montants HTG et USD restent séparés; aucune conversion implicite n'est effectuée. Les statuts relationnels sont des indicateurs opérationnels, pas des évaluations de la capacité financière d'une personne.
