# Installation de SOATY comme application

SOATY fournit un manifeste Web App, une icône vectorielle et un Service Worker à portée limitée. Le site doit être servi en HTTPS (ou depuis localhost en développement).

## Installer

- **Android / Chrome ou Edge :** ouvrir SOATY, puis utiliser « Installer l’application » ou « Ajouter à l’écran d’accueil » dans le menu du navigateur.
- **iPhone / iPad :** ouvrir SOATY dans Safari, toucher « Partager », puis « Sur l’écran d’accueil ».

Le manifeste configure le nom, l’icône, la couleur du thème, l’écran de lancement et le mode autonome.

## Politique du Service Worker

- Les navigations restent réseau d'abord. Si le réseau est indisponible, le navigateur reçoit uniquement la page publique `/offline.html`.
- Seuls les fichiers immuables `/_next/static/*`, l'icône publique et le manifeste peuvent être mis en cache.
- Les requêtes `/api/*), sessions, espaces privés, données personnelles, justificatifs et parcours de paiement ne sont jamais mis en cache par ce Service Worker.
- Les écritures ne sont jamais interceptées. La synchronisation des brouillons chiffrés reste gérée par IndexedDB et `/api/sync/offline`.
- Un paiement ne peut être considéré comme confirmé qu'après validation en ligne côté serveur et par le prestataire.

Cette page de secours ne rend pas les espaces privés utilisables hors ligne. Elle évite seulement une page réseau vide et indique clairement les limites.

## Vérification après déploiement

1. Ouvrir `/manifest.webmanifest` et vérifier que le JSON est valide.
2. Vérifier que `/icon.svg`, `/sw.js` et `/offline.html` répondent correctement.
3. Dans DevTools > Application > Service Workers, vérifier l'enregistrement du worker à la racine.
4. Dans DevTools > Network, confirmer que les requêtes `/api/*` restent réseau uniquement et ne figurent dans aucun cache.
5. Après avoir visité l'application en ligne, couper le réseau et vérifier que la navigation affiche la page de secours, sans prétendre qu'un paiement ou un espace privé est disponible hors ligne.
