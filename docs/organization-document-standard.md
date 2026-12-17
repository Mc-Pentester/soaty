# Norme d'en-tête des documents SOATY

Tous les documents officiels générés ou imprimés depuis SOATY doivent utiliser une identité institutionnelle commune. L'en-tête ne doit pas être recréé localement dans chaque écran ou générateur.

## Identité commune

Le composant partagé est défini dans `src/lib/organization-identity.ts` :
- nom : **SOATY** ;
- nom complet : **Sove Avni Timoun Yo** ;
- logo officiel : `/brand/soaty-logo.svg` ;
- coordonnées institutionnelles facultatives.

Les coordonnées sont configurables par variables d'environnement publiques :
- `NEXT_PUBLIC_SOATY_ADDRESS`
- `NEXT_PUBLIC_SOATY_PHONE`
- `NEXT_PUBLIC_SOATY_EMAIL`
- `NEXT_PUBLIC_SOATY_WEBSITE`

Si une coordonnée n'est pas configurée, elle est omise de l'en-tête plutôt que remplacée par une valeur inventée.

## Règle de production

Chaque reçu PDF, rapport imprimable, export tabulaire destiné à être diffusé, attestation, formulaire ou autre document administratif doit afficher :
1. le logo officiel ;
2. le nom SOATY et son nom complet ;
3. les coordonnées configurées, si disponibles ;
4. le titre précis du document ;
5. la date de production et les références utiles au document.

Les données sensibles ne doivent pas être ajoutées à l'en-tête ou aux exports par défaut. Les coordonnées des responsables légaux des bénéficiaires restent exclues des listes partageables ou imprimables.

## Intégrations communes

- Les reçus PDF utilisent `drawOrganizationPdfHeader` dans `src/lib/organization-document.ts`.
- Les reçus destinés aux administrateurs, aux membres et aux donateurs publics doivent passer par le générateur PDF commun.
- Les vues administratives imprimables utilisent `ORGANIZATION_DOCUMENT_IDENTITY` et le logo officiel.
- Les exports CSV diffusables commencent par les informations institutionnelles et le titre du rapport.

Toute nouvelle fonctionnalité qui génère un document doit réutiliser ces composants et ne doit pas coder en dur une variante d'en-tête.
