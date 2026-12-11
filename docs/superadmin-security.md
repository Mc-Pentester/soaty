# Séparation SUPERADMIN / ADMIN

## SUPERADMIN
- Rôle de plateforme, provisionné uniquement par `npm run superadmin:create`.
- N'obtient aucune permission opérationnelle dans le catalogue RBAC ordinaire.
- Accède à `/superadmin` et `/api/platform/admins` uniquement via `requireSuperadmin`.
- Peut créer, lister, renommer, désactiver et réactiver les comptes ADMIN.
- Ne peut pas être créé ou modifié par les API ordinaires de gestion des utilisateurs.
- Le bootstrap est à usage unique par base. Pour promouvoir un compte ADMIN existant, le script exige son mot de passe actuel.

## ADMIN
- Rôle opérationnel SOATY et conserve les permissions métier existantes.
- Peut gérer les comptes opérationnels non-ADMIN selon les permissions existantes.
- Ne peut ni créer, ni promouvoir, ni désactiver, ni réactiver un autre ADMIN.
- Ne peut pas accéder aux routes de superadministration.

## Périmètre actuel
Le schéma ne contient pas encore de modèle Organization ni de clé organizationId. Cette livraison sépare les privilèges plateforme et opérationnels, mais ne fournit pas encore de cloisonnement multi-organisations. Ce chantier devra être conçu séparément avant d'ouvrir la plateforme à plusieurs organisations.
