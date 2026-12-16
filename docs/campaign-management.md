# Gestion des campagnes

## Données et publication
- Chaque objectif est défini dans une seule devise : HTG ou USD, stockée en unités mineures entières.
- Les dons validés sont agrégés par campagne et par devise; aucune conversion implicite n'est effectuée.
- Une campagne créée est un brouillon et reste invisible au public.
- Seules les campagnes au statut `PUBLISHED`, actives et dans leur période de collecte sont visibles.
- Les campagnes existantes actives sont migrées vers `PUBLISHED` pour préserver leur visibilité lors du déploiement.

## Cycle de vie
`DRAFT → PENDING_APPROVAL → CHANGES_REQUESTED → PENDING_APPROVAL → APPROVED → PUBLISHED → SUSPENDED → PUBLISHED`\n\nUne demande de correction ou un refus depuis `PENDING_APPROVAL` exige un motif. `REJECTED` est un état terminal; une campagne refusée ne peut pas être resoumise.

Une campagne publiée peut aussi passer à `COMPLETED`; les campagnes terminées, suspendues ou approuvées peuvent ensuite être archivées. Les transitions sont contrôlées côté serveur et enregistrées dans `AuditLog`.

## Permissions
- `ADMIN`: gestion, soumission, approbation, publication, suspension, archivage et mise en avant.
- `PROJECT_MANAGER`: création, modification de ses propres brouillons ou campagnes retournées pour correction et soumission/resoumission. Il ne peut ni consulter ni modifier les campagnes d’un autre responsable.
- `TREASURER`: approbation, suspension et archivage; ne peut pas publier.
- `COLLECTOR`: lecture des campagnes publiées uniquement.

## Confidentialité
- Les champs bénéficiaires sont des résumés non nominatifs; aucun nom, contact, dossier ou identifiant d'enfant ne doit être saisi.
- Les URLs publiques utilisent un slug non sensible, jamais les données personnelles.
- Les créations, modifications et transitions sont inscrites dans le journal d'audit.


## Planification du projet
- Chaque campagne peut décrire ses besoins, objectifs et étapes dans des listes distinctes; chaque élément est limité à 240 caractères et 20 éléments par liste.
- Ces listes sont visibles sur la page publique de la campagne après publication.
- Les éléments décrivent le projet et ne doivent contenir aucune donnée personnelle d'enfant ou de bénéficiaire.
- Les listes sont facultatives pour préserver la compatibilité des campagnes historiques.
