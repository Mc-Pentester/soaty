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

**Correction appliquée dans cette PR :** le layout utilise maintenant `requireRole`, qui relit le compte actif et le rôle courant en base. La navigation continue d'utiliser la matrice centrale `hasPermission`.

## Constat 2 — Rate limiting lié à un en-tête d'adresse IP propre à Cloudflare

**Risque : élevé pour la disponibilité, dépendant de l'hébergement.** `src/lib/rate-limit.ts` exige `cf-connecting-ip`. Sur un hébergement qui ne fournit pas cet en-tête, les routes publiques protégées par le rate limiting renvoient `503 RATE_LIMIT_UNAVAILABLE`. La stratégie d'identification doit être alignée sur le proxy de confiance réellement utilisé en production. Ne pas accepter aveuglément un en-tête client falsifiable.

**Correction de code appliquée :** le rate limiter échoue fermé si `CF-Connecting-IP` manque ou est invalide et ignore `X-Forwarded-For` / `X-Real-IP` fournis par le client; des tests vérifient ces cas et l'impossibilité de contourner le quota en falsifiant XFF. **Point de déploiement encore ouvert :** Render documente l'usage de XFF, mais ce header n'est sûr que si la chaîne de proxies et l'écrasement des valeurs entrantes sont vérifiés. SOATY ne bascule pas vers XFF sans cette preuve. L'origine doit être protégée afin que `CF-Connecting-IP` soit fiable.

## Constat 3 — Énumération des comptes par l'inscription publique

**Risque : moyen.** La route `POST /api/public/register` répondait `409 EMAIL_ALREADY_EXISTS` lorsqu'une adresse était déjà utilisée. Cela permettait à un tiers de vérifier l'existence d'un compte membre. Le contrôle de débit était uniquement basé sur l'adresse IP, ce qui permettait aussi de répartir les tentatives sur plusieurs adresses sources.

**Correction dans cette PR :** réponse générique identique à une inscription acceptée en cas de conflit d'adresse, et deuxième limite horaire par adresse e-mail normalisée. La clé persistée est un HMAC, pas l'adresse brute. Des tests ciblent le conflit d'unicité, la réponse générique et le dépassement du quota par boîte.

## Constat 4 — Révocation des sessions après réinitialisation du mot de passe

**Risque : moyen.** Les sessions NextAuth utilisent des JWT d'une durée maximale de huit heures. La réinitialisation du mot de passe remplace le hash et consomme les jetons de réinitialisation, mais le modèle utilisateur ne comporte pas encore de version de session ou de date de changement de mot de passe vérifiée à chaque requête. Un JWT déjà émis pourrait donc rester utilisable jusqu'à son expiration si le compte reste actif et conserve son rôle.

**Correction dans cette PR :** ajout de `User.sessionVersion`, incrément atomique lors de la réinitialisation, et revalidation de chaque JWT dans le callback NextAuth. Un jeton ancien, désactivé ou dont le rôle a changé est rejeté/synchronisé avant d'être remis en session. Les JWT antérieurs au déploiement, dépourvus de version, sont invalidés et nécessitent une nouvelle connexion.

## Contrôles à terminer

- Vérifier chaque route `/api/internal/**` : permission côté serveur, validation stricte, erreurs et audit.
- Vérifier les routes d'inscription, vérification d'adresse e-mail et réinitialisation du mot de passe : anti-abus, expiration, usage unique et réponses anti-énumération.
- Vérifier les cookies/sessions, la révocation après désactivation et réinitialisation du mot de passe, les en-têtes HTTP et les politiques de cache. La révocation par `sessionVersion` est implémentée; compléter par une vérification des cookies et en-têtes.
- Ajouter des tests d'autorisation négatifs et de sécurité des parcours sensibles.
- Revoir les logs pour éviter l'exposition de données personnelles, de tokens ou de secrets.
- Exécuter la CI complète et traiter chaque constat confirmé.

## Limites

Cet audit est une revue de code ciblée, pas un test d'intrusion externe ni une certification. Aucun secret de production, compte marchand ou système en ligne n'a été testé. La page d'accueil approuvée et son CSS ne font pas partie des fichiers modifiés.

## Constat 5 — Accès trop large au rapport financier consolidé

**Risque : élevé.** La route `GET /api/internal/reports/financial` vérifiait `reports:read`, permission également accordée au rôle `PROJECT_MANAGER`. Or cette route expose les totaux globaux des dons validés, les dépenses, les soldes HTG/USD, les dons en attente et les répartitions par canal et campagne. Cela dépasse le périmètre de lecture des opérations de projet.

**Correction dans cette PR :** la route exige désormais `treasury:read`, permission accordée uniquement à `ADMIN` et `TREASURER`. Les tests de matrice de rôles verrouillent cette frontière. L'accès aux rapports de campagne reste soumis à la permission distincte `reports:read` et fera l'objet d'un contrôle de portée métier dédié.

## Constat 6 — En-têtes HTTP de sécurité et cache API

**Risque : moyen.** La configuration Next.js désactivait déjà l'en-tête `X-Powered-By`, mais ne définissait pas de politique commune pour le framing, le MIME sniffing, le référent, les permissions navigateur ou le cache des réponses API.

**Correction dans cette PR :** ajout de `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, une `Permissions-Policy` restrictive et HSTS en production. Toutes les routes `/api/**` reçoivent `Cache-Control: private, no-store, max-age=0`. Une politique CSP stricte reste à définir après inventaire des scripts, styles et ressources externes effectivement utilisés, afin de ne pas casser le paiement ni les images des campagnes.

## Constat 7 — Exposition des coordonnées des donateurs aux responsables de projet

**Risque : moyen.** La route `GET /api/internal/donors` renvoie les champs `email` et `phone` à tout rôle disposant de `donors:read`. Cette permission était attribuée à `PROJECT_MANAGER`, alors que ce rôle dispose déjà de la lecture des dons et des rapports de projet et n'a pas besoin, pour gérer les campagnes, d'accéder au répertoire complet des coordonnées personnelles. Les collecteurs conservent cet accès pour le suivi de terrain; la trésorerie et l'administration le conservent pour la gestion et la réconciliation.

**Correction dans cette PR :** retrait de `donors:read` du rôle `PROJECT_MANAGER`. L'accès à l'accueil d'administration est désormais fondé sur le rôle du personnel actif, et non sur cette permission de données; les liens et sections donateurs restent conditionnés à la permission. Les tests verrouillent l'accès refusé aux responsables de projet sans supprimer leurs permissions de gestion des campagnes et de lecture des dons.

## Constat 8 — Rapports de campagne non limités à un portefeuille de projets

**Risque : à confirmer selon le modèle opérationnel.** `GET /api/internal/campaigns/[id]/report` autorise tout rôle ayant `reports:read`, notamment les responsables de projet, à consulter les contributions validées de n'importe quelle campagne en connaissant son identifiant. Le schéma actuel ne comporte pas de relation d'affectation entre un responsable de projet et une campagne; ajouter un filtre par propriétaire serait donc impossible sans définir et migrer ce modèle métier.

**Correction dans cette PR :** l'accès à ce rapport est désormais réservé à `ADMIN` et `TREASURER` jusqu'à l'introduction d'un modèle explicite d'affectation des campagnes. Des tests vérifient le refus pour un utilisateur non autorisé et l'absence de session. Les responsables de projet conservent leurs permissions de gestion des campagnes, mais ne peuvent plus consulter les rapports financiers de toutes les campagnes.


## Constat 9 — Création abusive de demandes de dons par rotation d'adresses IP

**Risque : moyen.** `POST /api/public/donation-intents` était protégé par un quota par adresse IP, mais une attaque répartie sur plusieurs adresses pouvait continuer à soumettre des demandes pour une même adresse e-mail ou un même téléphone.

**Correction dans cette PR :** ajout de quotas horaires indépendants par e-mail et par téléphone, en plus du quota IP existant. Les téléphones sont normalisés avant calcul de la clé et le rate limiter ne conserve qu'un HMAC de l'identifiant. Des tests couvrent le dépassement du quota e-mail et la normalisation du téléphone.

## Constat 10 — Rapports de campagne sans cloisonnement par responsable

**Risque : élevé.** `GET /api/internal/campaigns/[id]/report` autorisait tout rôle ayant `reports:read`, notamment les responsables de projet, à consulter les contributions validées de n'importe quelle campagne en connaissant son identifiant. Le schéma actuel ne comporte pas de relation d'affectation entre un responsable de projet et une campagne.

**Correction dans cette PR :** l'accès à ce rapport est désormais réservé à `ADMIN` et `TREASURER` jusqu'à l'introduction d'un modèle explicite d'affectation des campagnes. Des tests vérifient le refus pour un utilisateur non autorisé et la réponse 401 sans session. Les responsables de projet conservent leurs autres permissions de gestion des campagnes.

## Revue complémentaire des routes publiques de paiement et de compte

Les routes de demande de réinitialisation et de renvoi de vérification appliquent des réponses génériques et des quotas IP + e-mail. La validation d'e-mail ne consomme pas de jeton sur GET afin de ne pas être déclenchée par les scanners de liens; le POST consomme le jeton de façon transactionnelle. La route de statut de paiement ne renvoie aucune coordonnée personnelle; les références de paiement sont générées avec `randomUUID` dans le checkout. Le retour Tranzak vérifie la signature et revalide la transaction auprès du fournisseur avant toute redirection de confirmation.
