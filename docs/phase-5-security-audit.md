# Phase 5 — Audit initial de sécurité et fiabilité

Base auditée : `main` après intégration de la Phase 4 (`31767030a28f22ed7f4ffa34fef44cb4127ddec3`).

## Périmètre examiné

- Authentification NextAuth et sessions JWT
- Autorisation centralisée et navigation d'administration
- Rate limiting et identification du client
- API de dons et de paiements publics
- Webhook Tranzak et tâches planifiées
- Création de comptes du personnel et audit trail

## Constat 1 — Accès à l'interface admin fondé sur un rôle JWT potentiellement périmé

**Risque : moyen.** Les API internes revalident déjà le compte et les permissions dans PostgreSQL via `requirePermission` / `requireRole`. En revanche, le layout serveur `/admin` lisait le rôle de la session JWT et construisait la navigation sans vérifier si le compte était encore actif ni si son rôle avait changé. Un utilisateur désactivé ou rétrogradé pouvait donc continuer à voir l'interface d'administration jusqu'à expiration de sa session, même si les API protégées refusaient les opérations.

**Correction en cours dans cette PR :** le layout utilise maintenant `requireRole`, qui relit le compte actif et le rôle courant en base. La navigation continue d'utiliser la matrice centrale `hasPermission`.

## Constat 2 — Rate limiting lié à un en-tête d'adresse IP propre à Cloudflare

**Risque : élevé pour la disponibilité, dépendant de l'hébergement.** `src/lib/rate-limit.ts` exige `cf-connecting-ip`. Sur un hébergement qui ne fournit pas cet en-tête, les routes publiques protégées par le rate limiting renvoient `503 RATE_LIMIT_UNAVAILABLE`. La stratégie d'identification doit être alignée sur le proxy de confiance réellement utilisé en production. Ne pas accepter aveuglément un en-tête client falsifiable.

**Suite :** vérifier l'en-tête garanti par l'hébergeur cible, documenter la frontière de confiance et ajouter des tests pour en-tête absent, invalide et falsifié avant de modifier la résolution IP.

## Contrôles à terminer

- Vérifier chaque route `/api/internal/**` : permission côté serveur, validation stricte, erreurs et audit.
- Vérifier les routes d'inscription, vérification d'adresse e-mail et réinitialisation du mot de passe : anti-abus, expiration, usage unique et réponses anti-énumération.
- Vérifier les cookies/sessions, la révocation après désactivation, les en-têtes HTTP et les politiques de cache.
- Ajouter des tests d'autorisation négatifs et de sécurité des parcours sensibles.
- Revoir les logs pour éviter l'exposition de données personnelles, de tokens ou de secrets.
- Exécuter la CI complète et traiter chaque constat confirmé.

## Limites

Cet audit est une revue de code ciblée, pas un test d'intrusion externe ni une certification. Aucun secret de production, compte marchand ou système en ligne n'a été testé. La page d'accueil approuvée et son CSS ne font pas partie des fichiers modifiés.
