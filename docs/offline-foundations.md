# Fondations hors ligne SOATY

## Stockage local et chiffrement
- IndexedDB conserve uniquement les enveloppes chiffrées, leur IV et la version de clé. Les clés ne sont jamais persistées.
- Chaque brouillon local conserve la dernière version serveur acquittée (serverVersion).
- Chaque opération possède une clé d'idempotence stable. Une reprise réseau renvoie exactement la même opération et la même clé.
- Les anciennes entrées IndexedDB sont lues avec une version serveur initiale de 0.

## Transport et reprises
- syncOfflineDrafts(ownerId) utilise POST /api/sync/offline avec les cookies de session same-origin.
- Le serveur déduit le propriétaire de la session et revalide le rôle et le compte actif dans PostgreSQL.
- Les réponses SYNCED et REPLAYED mettent à jour la version locale. Les opérations suivantes du même brouillon sont ré-ancrées sur cette version avant leur envoi.
- Les erreurs réseau, 408, 425, 429 et 5xx sont reprises avec délai exponentiel plafonné. Les réponses d'autorisation bloquent la file; les erreurs permanentes ne sont pas rejouées automatiquement.
- fetchServerOfflineDrafts() récupère les enveloppes chiffrées autorisées par le serveur.

## Conflits
- Un conflit conserve le brouillon local et marque l'opération CONFLICT; les opérations suivantes du même brouillon sont suspendues.
- listOfflineConflicts(ownerId) expose les conflits à l'interface.
- resolveOfflineConflict permet un choix explicite: conserver la version locale avec une nouvelle clé d'idempotence et la version serveur courante, ou adopter la version serveur. Aucune version locale n'est silencieusement écrasée.

## Sécurité financière
La file n'accepte que donation.draft, campaign.draft et beneficiary.draft. Elle ne transporte aucun paiement, validation de don, approbation, transfert ou décaissement. Un brouillon ou une synchronisation réussie ne constitue jamais une transaction financière confirmée. Un paiement ne peut être confirmé que par le parcours serveur en ligne après vérification du prestataire.

## Cycle de vie du compte
Appeler purgeOfflineData(ownerId) après déconnexion, changement de compte ou révocation confirmée. Le serveur reste l'autorité pour les permissions; une copie locale ne confère aucun droit.
