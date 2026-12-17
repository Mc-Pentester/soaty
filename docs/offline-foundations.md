# Fondations hors ligne SOATY

Cette première couche fournit un stockage IndexedDB limité aux brouillons chiffrés et une file d'opérations locale.

## Garanties de cette étape

- Les enregistrements stockés contiennent uniquement un texte chiffré, un IV et une version de clé. La clé de chiffrement ne doit jamais être enregistrée dans IndexedDB.
- Chaque opération possède un identifiant stable utilisé comme clé d'idempotence lors de la synchronisation.
- La file est isolée par identifiant de compte et ne traite que les brouillons explicitement autorisés.
- La synchronisation s'arrête hors ligne, applique des reprises avec délai exponentiel et conserve les conflits pour résolution ultérieure.
- `purgeOfflineData(ownerId)` doit être appelé lors de la déconnexion, du changement de compte ou après confirmation d'une révocation.

## Interdictions

Cette file n'accepte aucune opération de paiement, validation de don, approbation de dépense, transfert ou décaissement. Un brouillon local n'est jamais une transaction financière confirmée. Les paiements restent en attente jusqu'à confirmation serveur vérifiée du prestataire.

## Limites volontaires

Cette PR ajoute le socle de stockage et le contrat de transport, pas encore les formulaires hors ligne ni une route serveur de synchronisation. Le prochain incrément devra implémenter une API authentifiée qui revalide le compte actif et les permissions en base, vérifie l'idempotence côté PostgreSQL et traite les conflits de version. Tant que cette API n'est pas livrée, aucun envoi réel ne doit être branché à `syncPendingDrafts`.

Le chiffrement doit être effectué par la couche appelante avec une clé de session appropriée; les secrets et clés ne doivent pas être persistés avec les brouillons. La suppression locale ne remplace pas la révocation serveur.
