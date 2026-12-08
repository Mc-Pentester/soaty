# Paiements SOATY — Tranzak

## Parcours réel

1. Le visiteur envoie une intention de contribution. Cette intention reste distincte du registre des dons.
2. Pour une intention HTG, il choisit MonCash ou NatCash. Le serveur crée une tentative persistée avec une référence SOATY unique.
3. Le serveur appelle Tranzak avec la clé privée et redirige le navigateur vers l'URL HTTPS renvoyée par le prestataire.
4. Le webhook Tranzak est vérifié sur le corps brut avec HMAC-SHA256 et comparaison à temps constant.
5. Le serveur relit la transaction auprès de Tranzak et compare identifiant, référence, montant et devise à la tentative locale.
6. Une transaction DB idempotente crée le don validé, le reçu final, le journal d'audit et marque l'intention comme payée. Les webhooks répétés ne créent pas de doublon.

Le retour du navigateur n'est jamais une preuve de paiement. Seule une confirmation vérifiée côté serveur modifie le registre.

## Activation production

Configurer dans l'environnement serveur SOATY :

- `TRANZAK_API_KEY` : clé live commençant par `tk_live_`.
- `TRANZAK_WEBHOOK_SECRET` : secret propre au site Tranzak commençant par `whsec_`.
- `NEXTAUTH_SECRET` : secret aléatoire d'au moins 32 caractères (également utilisé pour hacher les clés IP du rate limiting).
- `RATE_LIMIT_HASH_SECRET` : facultatif, secret aléatoire dédié d'au moins 32 caractères.

Enregistrer dans Tranzak le webhook HTTPS public :
`https://<domaine-public-soaty>/api/webhooks/tranzak`

Les clés `tk_test_` sont volontairement refusées par l'application. Aucun paiement sandbox, mock ou événement fabriqué n'est accepté dans le registre. La mise en production dépend de l'approbation/KYC du compte marchand SOATY et de la disponibilité des méthodes dans le tableau de bord Tranzak.

## Moyens et devises

Cette première intégration active MonCash et NatCash en HTG. Les cartes et les paiements USD sont exclus de ce parcours initial : ils nécessitent le widget carte et une gestion explicite de la conversion. Aucun taux implicite n'est appliqué.

## Rate limiting

- Création d'intention : 5 requêtes par adresse IP hachée / 15 minutes.
- Création de checkout : 3 requêtes par adresse IP hachée / 15 minutes.
- Les compteurs sont atomiques et partagés entre instances via PostgreSQL.
- Les adresses IP brutes ne sont pas stockées. Le reverse proxy de production doit remplacer les en-têtes IP par l'adresse client fiable.

Les webhooks ne sont pas soumis à ce rate limit : leur authentification repose sur la signature cryptographique et leur déduplication transactionnelle.
