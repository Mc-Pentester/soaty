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


## API serveur de synchronisation

La route authentifiée `/api/sync/offline` accepte des lots de 1 à 10 opérations chiffrées. Le propriétaire est toujours dérivé de la session NextAuth; aucun `ownerId` fourni par le terminal n'est accepté. Chaque opération est revalidée dans une transaction PostgreSQL contre le compte actif et son rôle actuel.

- `POST`: enregistre ou met à jour un brouillon chiffré avec `draftId`, `idempotencyKey` et `baseVersion`.
- `GET`: retourne au maximum 100 brouillons du compte connecté, uniquement pour les catégories encore autorisées.
- Une clé d'idempotence est unique par compte. La même clé et le même contenu rejouent le résultat d'origine; la réutiliser avec un contenu différent renvoie `409 IDEMPOTENCY_KEY_REUSED`.
- La version attendue doit correspondre à la version serveur. Sinon, l'API renvoie `CONFLICT` et ne remplace aucune donnée.
- Les changements de rôle et désactivations de compte sont vérifiés depuis PostgreSQL pendant la transaction.
- Les données restent chiffrées côté client; le serveur ne reçoit jamais les clés de chiffrement.

Permissions requises: `donation.draft` → `donations:create`, `campaign.draft` → `campaigns:manage`, `beneficiary.draft` → `beneficiaries:manage`. Toute autre catégorie, y compris les paiements, validations, approbations et décaissements, est refusée.

Cette API synchronise des enveloppes de brouillons, pas des écritures métier. La publication d'une campagne, la création effective d'un bénéficiaire, la validation d'un don et toute opération financière doivent continuer à passer par leurs routes métier en ligne avec leurs propres contrôles et journaux d'audit. Le client doit conserver son brouillon local en cas de conflit et soumettre une nouvelle clé d'idempotence après résolution.
