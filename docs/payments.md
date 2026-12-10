# Paiements SOATY — Tranzak

## Parcours réel

1. Le visiteur envoie une intention de contribution. Cette intention reste distincte du registre des dons.
2. Pour une intention HTG, il choisit MonCash ou NatCash. Le serveur crée une tentative persistée avec une référence SOATY unique.
3. Le serveur appelle Tranzak avec la clé privée et redirige le navigateur vers l'URL HTTPS renvoyée par le prestataire.
4. Le webhook Tranzak est vérifié sur le corps brut avec HMAC-SHA256 et comparaison à temps constant.
5. Conformément à la documentation Tranzak, le webhook HMAC signé est le signal primaire de confirmation. SOATY vérifie l'événement, la référence, le montant, la devise et le statut final avant règlement. Le retour navigateur et le scheduler relisent en plus l'état réel auprès de Tranzak; le webhook n'attend pas un second appel API afin de répondre rapidement aux notifications et éviter les retries inutiles.
6. Une transaction DB idempotente crée le don validé, le reçu final, le journal d'audit et marque l'intention comme payée. Les webhooks répétés ne créent pas de doublon.
7. Le retour navigateur est également signé et vérifié, puis le serveur relit la transaction. Le navigateur ne peut jamais déclarer lui-même un paiement réussi.
8. Un endpoint de réconciliation permet de retrouver les paiements terminés si le webhook ou le retour n'arrive pas.

Le retour du navigateur n'est jamais une preuve de paiement. Seule une confirmation vérifiée côté serveur modifie le registre. Un événement webhook signé ne suffit pas à lui seul : sa signature, son type, son statut, sa référence, son montant et sa devise doivent tous correspondre à la tentative SOATY. Les événements répétés sont dédupliqués et le règlement est idempotent.

## Confirmations et reçus automatiques

Après la validation serveur d'un paiement, le règlement crée dans la même transaction PostgreSQL un événement d'outbox si le donateur a fourni une adresse e-mail. L'événement contient le numéro de reçu, le montant, la devise et la campagne; aucun e-mail n'est créé pour un paiement non validé. Le worker `GET /api/cron/payment-email-outbox` envoie un e-mail Resend avec le reçu PDF en pièce jointe. Il utilise des verrous PostgreSQL (`SKIP LOCKED`), une clé d'idempotence Resend, des reprises avec délai exponentiel et un état terminal après huit tentatives.

Configurer `PAYMENT_EMAIL_OUTBOX_SECRET` avec une valeur aléatoire d'au moins 32 caractères. Le workflow GitHub Actions `.github/workflows/payment-email-outbox.yml` appelle automatiquement `GET /api/cron/payment-email-outbox` toutes les 5 minutes; configurer les secrets de dépôt `SOATY_BASE_URL` (URL publique de l'application) et `PAYMENT_EMAIL_OUTBOX_SECRET`. Le workflow peut aussi être lancé manuellement. Configurer côté hébergeur `RESEND_API_KEY`, `RESEND_FROM_EMAIL` et un domaine d'envoi vérifié. Surveiller les événements en état `FAILED` dans la table `EmailOutbox`; ils nécessitent une intervention.

## Activation production

Configurer dans l'environnement serveur SOATY :

- `TRANZAK_API_KEY` : clé live commençant par `tk_live_`.
- `TRANZAK_WEBHOOK_SECRET` : secret propre au site Tranzak commençant par `whsec_`.
- `NEXTAUTH_SECRET` : secret aléatoire d'au moins 32 caractères (également utilisé pour hacher les clés IP du rate limiting).
- `RATE_LIMIT_HASH_SECRET` : facultatif, secret aléatoire dédié d'au moins 32 caractères.
- `PAYMENT_RECONCILIATION_SECRET` : secret aléatoire d'au moins 32 caractères pour le scheduler.
- `PAYMENT_EMAIL_OUTBOX_SECRET` : secret aléatoire d'au moins 32 caractères pour le worker des reçus.

Configurer dans Tranzak, Developer → Websites :

- Webhook HTTPS : `https://<domaine-public-soaty>/api/webhooks/tranzak`
- Return URL HTTPS : `https://<domaine-public-soaty>/api/payments/tranzak/return`

Appeler périodiquement `GET /api/cron/tranzak-reconcile` (par exemple toutes les 5 minutes) avec l'en-tête `Authorization: Bearer <PAYMENT_RECONCILIATION_SECRET>`. L'endpoint ne traite que les tentatives encore en attente depuis au moins 15 minutes et vérifie chaque statut directement auprès de Tranzak.

Les clés `tk_test_` sont volontairement refusées par l'application. Aucun paiement sandbox, mock ou événement fabriqué n'est accepté dans le registre. La mise en production dépend de l'approbation/KYC du compte marchand SOATY et de la disponibilité des méthodes dans le tableau de bord Tranzak.

## Moyens et devises

Cette première intégration active MonCash et NatCash en HTG. Les cartes et les paiements USD sont exclus de ce parcours initial : ils nécessitent le widget carte et une gestion explicite de la conversion. Aucun taux implicite n'est appliqué.

## Rate limiting

- Création d'intention : 5 requêtes par adresse IP hachée / 15 minutes.
- Création de checkout : 3 requêtes par adresse IP hachée / 15 minutes.
- Consultation du statut : 12 requêtes par adresse IP hachée / 5 minutes.
- Les compteurs sont atomiques et partagés entre instances via PostgreSQL.
- Les adresses IP brutes ne sont pas stockées. Le rate limiter ne fait confiance qu'à `CF-Connecting-IP` fourni par l'edge Cloudflare de Render et ignore `X-Forwarded-For` / `X-Real-IP`, qui peuvent contenir des valeurs fournies par le client. Si ce header est absent ou invalide, les endpoints protégés échouent en mode fermé (503).
- Avant production, vérifier sur le domaine public SOATY que `CF-Connecting-IP` est présent et correspond à l'adresse client, y compris avec un `X-Forwarded-For` volontairement falsifié. Ne pas exposer le service par un chemin direct qui contournerait l'edge de confiance. Les tests automatisés vérifient que les en-têtes non fiables ne changent pas la clé du rate limiter.

Les webhooks ne sont pas soumis à ce rate limit : leur authentification repose sur la signature cryptographique et leur déduplication transactionnelle.
