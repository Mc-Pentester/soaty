# Phase 12 — Parcours opérationnels et navigation contextuelle

## Lot 12.2 — Navigation transversale des équipes

- Chaque page d'administration dispose d'un retour explicite vers l'espace de travail.
- Les raccourcis contextuels sont calculés à partir du catalogue déjà filtré côté serveur selon le rôle : collecteur, trésorier, responsable de projet ou administrateur.
- Les liens conservent les paramètres de recherche, de pagination et la langue sélectionnée.
- Le changement de langue ne perd plus les filtres présents dans l'URL.
- Le lien de déconnexion retourne à la connexion dans la langue active.

## Lot 12.3 — Utilisation mobile et accessibilité

- Barre contextuelle repliable naturellement sur petits écrans, avec contrôles tactiles.
- Tableaux opérationnels conservant leur largeur utile et défilant horizontalement plutôt que de compresser les colonnes.
- Focus clavier visible sur les liens et contrôles.
- Libellés explicites pour le sélecteur de langue et la navigation de tâches.

## Règles de sécurité

- Aucun droit nouveau n'est accordé par les raccourcis.
- Les raccourcis utilisent exclusivement les destinations déjà filtrées par `getAdminModulesForRole`.
- Les API et pages conservent leurs contrôles d'autorisation côté serveur.
- Aucune modification du registre financier, des paiements ou de la page d'accueil publique.

## Tests

- Préservation des filtres et remplacement de la langue dans les URL.
- Sélection de tâches voisines limitée au même groupe et aux modules autorisés.
- Repli contrôlé pour les routes non cataloguées.
