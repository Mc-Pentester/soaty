# Phase 12 — Traduction des formulaires métier

Les formulaires des modules bénéficiaires, programmes humanitaires, aides distribuées et suivi de l'impact utilisent la langue active de l'espace d'administration (français, créole haïtien ou anglais).

- Les libellés, choix de formulaires, titres et textes de confidentialité sont traduits.
- Les valeurs métier envoyées aux API (codes de catégories, statuts, identifiants) restent inchangées.
- Les validations HTML et les contrôles d'autorisation côté serveur sont conservés.
- Le consentement du responsable légal reste obligatoire.
- Les informations individuelles sensibles sur les enfants ne sont pas ajoutées au formulaire.
- Les traductions manquantes retombent sur le français afin de ne jamais afficher une valeur vide.

Les tests couvrent la langue source, les traductions créole/anglais et le comportement de repli.
