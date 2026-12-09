# Vérification du rate limiting derrière Render

Le rate limiter de SOATY utilise exclusivement `CF-Connecting-IP`. Il ignore les valeurs entrantes `X-Forwarded-For` et `X-Real-IP`, et répond en mode fermé (503) si l'adresse edge est absente ou invalide.

## Contrôle avant mise en production

1. Déployer SOATY derrière l'edge Cloudflare/Render prévu pour le service. Ne pas exposer une origine alternative qui contourne cet edge.
2. Depuis un seul poste client, envoyer plusieurs requêtes de création d'intention à l'URL publique avec des valeurs `X-Forwarded-For` différentes. Le quota de 5 requêtes / 15 minutes doit rester partagé : changer ce header ne doit pas réinitialiser le compteur.
3. Vérifier dans les réponses que la sixième requête est limitée (HTTP 429). Répéter sur une nouvelle fenêtre de quota après expiration.
4. Vérifier que le service reçoit bien `CF-Connecting-IP` sur le domaine public. Si le header est absent, le rate limiter doit échouer en 503; ne pas réactiver un fallback vers `X-Forwarded-For`.
5. Répéter le contrôle sur le domaine personnalisé si différent du domaine `onrender.com`.

Exemple de requête (adapter le domaine et le corps valide) :

```powershell
curl.exe -i -X POST "https://<domaine-soaty>/api/public/donation-intents" `
  -H "Content-Type: application/json" `
  -H "X-Forwarded-For: 198.51.100.10" `
  --data-binary "{\"name\":\"Test\",\"email\":\"test@example.org\",\"amount\":\"10.00\",\"currency\":\"HTG\"}"
```

Changer volontairement la valeur de `X-Forwarded-For` entre les requêtes ne doit pas modifier l'identité client utilisée par le rate limiter.

**Important :** ce contrôle doit être réalisé sur le service déployé. La CI valide le comportement du code et des tests, mais ne peut pas prouver la configuration réelle du reverse proxy ni l'absence d'un accès direct à l'origine.
