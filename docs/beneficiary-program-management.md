# Phase 8.3 — Bénéficiaires et programmes humanitaires

## Périmètre livré
- Dossiers individuels par enfant, avec nom, code bénéficiaire unique, tranche d’âge et genre facultatif.
- Deux responsables légaux sont obligatoires et un troisième est facultatif; chacun dispose d’un nom et d’un téléphone.
- Profils bénéficiaires pseudonymisés par référence interne, tranche d'âge et genre facultatif.
- Programmes scolaires, alimentaires, sanitaires et généraux avec cycle de vie brouillon/actif/en pause/terminé/archivé.
- Inscriptions des bénéficiaires aux programmes.
- Registre des aides distribuées, rattachées à une inscription et à un programme.
- Évaluations d'impact avec indicateur, valeur initiale, valeur observée et unité.
- Journal d'audit des créations et changements sensibles.

## Protection de l'enfance et confidentialité
- Aucune date de naissance exacte, adresse précise ou diagnostic médical n'est demandé. Une photographie d'identification est facultative, recueillie uniquement avec le consentement explicite du responsable légal et conservée dans un stockage privé.
- Chaque enfant possède un dossier et une référence interne unique générée par le serveur. Les listes permettent une recherche par nom ou code.
- Deux responsables légaux sont obligatoires et un troisième peut être associé au dossier familial; leurs informations sont limitées au nom et au téléphone. La localité reste une information du foyer.
- Le consentement du responsable légal est obligatoire à la création du dossier familial et horodaté.
- Les API sont internes, vérifient les permissions côté serveur à chaque requête et renvoient les réponses sensibles avec `Cache-Control: private, no-store`.
- Aucune donnée de bénéficiaire n'est publiée sur le portail de dons.
- La désactivation d'une famille désactive également ses bénéficiaires. Les inscriptions et distributions historiques sont conservées; aucune suppression destructive n'est proposée.
- Les évaluations ne proposent aucun champ de notes libres : seuls les indicateurs et résultats agrégés sont enregistrés.

## Permissions
- ADMIN : gestion complète des bénéficiaires, programmes, aides et évaluations.
- PROJECT_MANAGER : gestion opérationnelle complète des quatre domaines.
- COLLECTOR : consultation et gestion des dossiers bénéficiaires, consultation des programmes et enregistrement/consultation des aides.
- TREASURER : consultation des programmes et des aides, sans accès aux coordonnées des responsables légaux ni aux dossiers familiaux.
- MEMBER : aucun accès administratif.

## Règles métier
- Une inscription ne peut être créée que pour un programme actif et un bénéficiaire/famille actifs.
- Une inscription unique par bénéficiaire et programme.
- Une aide ne peut être enregistrée que pour une inscription active dans un programme actif.
- Une évaluation d'impact peut être ajoutée pour un programme actif ou terminé.
- Les références sont générées côté serveur; les relations historiques sont protégées par des clés étrangères en suppression restrictive.
- Les évaluations sont des mesures déclaratives; elles ne constituent pas une preuve indépendante de l'impact.

## Déploiement
La migration `20261210130000_beneficiary_program_management` doit être appliquée sur PostgreSQL avant d'utiliser ces écrans. La CI valide le schéma et le code; elle ne déploie pas la migration en production automatiquement.
