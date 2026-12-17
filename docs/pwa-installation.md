# Installation de SOATY comme application

SOATY fournit un manifeste Web App et une icône vectorielle adaptée aux écrans de différentes densités. Le site doit être servi en HTTPS (ou depuis localhost en développement) pour être installé.

## Installer

- **Android / Chrome ou Edge :** ouvrir SOATY, puis utiliser « Installer l’application » ou « Ajouter à l’écran d’accueil » dans le menu du navigateur.
- **iPhone / iPad :** ouvrir SOATY dans Safari, toucher « Partager », puis « Sur l’écran d’accueil ».

Le manifeste configure le nom, l’icône, la couleur du thème, l’écran de lancement et le mode autonome.

## Politique hors ligne et sécurité

Cette étape rend l’application installable, mais ne met volontairement aucune page ni donnée en cache et n’ajoute pas de service worker. Les espaces administratifs, les sessions, les informations personnelles, les justificatifs et les parcours de paiement ne doivent jamais être servis depuis un cache hors ligne non contrôlé.

Le fonctionnement hors ligne et la synchronisation locale feront l’objet d’une étape distincte avec une politique d’accès, d’expiration et de révocation explicite. Un paiement ne peut être considéré comme confirmé qu'après validation côté serveur et par le prestataire.

## Vérification après déploiement

1. Ouvrir `/manifest.webmanifest` et vérifier que le JSON est valide.
2. Vérifier que `/icon.svg` répond avec le type MIME `image/svg+xml`.
3. Dans les outils de développement du navigateur, vérifier les informations du manifeste et l’absence d’erreurs d’installation.
4. Tester l’ajout à l’écran d’accueil sur Android et iOS.
