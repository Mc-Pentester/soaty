# Gestion des donateurs

## Fonctionnalités
- Création d'une fiche avec nom obligatoire et courriel/téléphone facultatifs.
- Recherche par nom, courriel ou téléphone et pagination serveur.
- Modification des coordonnées avec journal d'audit avant/après.
- Affichage du nombre de dons liés à chaque fiche.
- Aucune suppression depuis l'interface : les références de dons et justificatifs sont préservées.

## Autorisations
- ADMIN : création, lecture et gestion.
- COLLECTOR : création et lecture pour les opérations terrain.
- TREASURER et PROJECT_MANAGER : lecture.
- Les API revérifient le compte actif et les permissions côté serveur à chaque requête.

## Confidentialité
Ne collecter que les coordonnées nécessaires à la relation avec le donateur. Limiter l'accès aux rôles autorisés et ne jamais exposer ces coordonnées sur les pages publiques. Les exports et politiques de conservation seront traités dans un lot dédié.
